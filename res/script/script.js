(() => {
  const $ = id => document.getElementById(id);
  const lyricsInput = $('lyrics');
  const audioFile = $('audioFile');
  const audio = $('audio');
  const clock = $('clock');
  const progress = $('progress');
  const counter = $('counter');
  const status = $('status');
  const lyricsPreview = $('lyricsPreview');
  let lines = [];
  let nextLine = 0;
  let marks = [];
  let objectUrl = null;

  function getLines() {
    return lyricsInput.value.replace(/\r/g, '').split('\n').map(s => s.trim()).filter(Boolean);
  }
  function formatTime(seconds) {
    const total = Math.max(0, Math.floor(seconds * 100));
    const minutes = Math.floor(total / 6000);
    const secs = Math.floor((total % 6000) / 100);
    const centis = total % 100;
    return `[${String(minutes).padStart(2,'0')}:${String(secs).padStart(2,'0')}.${String(centis).padStart(2,'0')}]`;
  }
  function displayTime() {
    clock.textContent = formatTime(audio.currentTime).slice(1,-1);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      progress.style.width = `${Math.min(100, audio.currentTime / audio.duration * 100)}%`;
    }
  }
  function refresh() {
    lines = getLines();
    nextLine = Math.min(nextLine, lines.length);
    const hasAudio = !!audio.src;
    const finished = nextLine >= lines.length;

    counter.textContent = `${marks.length} de ${lines.length} líneas sincronizadas`;

    // Vista completa: línea pendiente resaltada y líneas ya marcadas confirmadas.
    lyricsPreview.replaceChildren();
    if (!lines.length) {
      const empty = document.createElement('div');
      empty.className = 'lyrics-empty';
      empty.textContent = 'Al principio no habrá ninguna línea marcada.';
      lyricsPreview.appendChild(empty);
    } else {
      const markedIndexes = new Set(marks.map(mark => mark.index));
      lines.forEach((line, index) => {
        const item = document.createElement('div');
        item.className = 'lyric-line';
        item.textContent = line;
        if (markedIndexes.has(index)) item.classList.add('is-marked');
        item.dataset.line = String(index);
        lyricsPreview.appendChild(item);
      });
      // Desplaza el propio recuadro hasta la última línea marcada.
      // Así la línea recién sincronizada queda siempre visible.
      const lastMark = marks[marks.length - 1];
      if (lastMark) {
        const latestMarked = lyricsPreview.querySelector(`[data-line="${lastMark.index}"]`);
        if (latestMarked) latestMarked.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }

    $('playBtn').disabled = !hasAudio;
    $('pauseBtn').disabled = !hasAudio;
    $('markBtn').disabled = !hasAudio || !lines.length || finished;
    $('undoBtn').disabled = marks.length === 0;
    $('downloadBtn').disabled = marks.length === 0;
    $('resetBtn').disabled = !hasAudio && marks.length === 0 && audio.currentTime === 0;
  }
  function markLine() {
    if (!audio.src || !lines.length || nextLine >= lines.length) return;
    marks.push({ index: nextLine, time: audio.currentTime, text: lines[nextLine] });
    nextLine++;
    refresh();
    status.textContent = `Línea marcada: ${formatTime(marks[marks.length - 1].time)} ${marks[marks.length - 1].text}`;
  }

  audioFile.addEventListener('change', () => {
    const file = audioFile.files && audioFile.files[0];
    if (!file) return;
    if (objectUrl) URL.revokeObjectURL(objectUrl);
    objectUrl = URL.createObjectURL(file);
    audio.src = objectUrl;
    $('trackName').textContent = file.name;
    marks = []; nextLine = 0;
    status.textContent = 'Canción cargada. Pulsa Reproducir y marca cada línea con Espacio.';
    refresh();
  });
  lyricsInput.addEventListener('input', () => {
    const oldCount = lines.length;
    lines = getLines();
    if (marks.length > 0 && lines.length !== oldCount) {
      status.textContent = 'Has cambiado la letra. Las marcas ya guardadas no se modifican; reinicia la sincronización si necesitas rehacerlas.';
    }
    refresh();
  });
  $('playBtn').addEventListener('click', async () => {
    // Quita el foco del botón para que Espacio no active su comportamiento nativo.
    $('playBtn').blur();
    try { await audio.play(); status.textContent = 'Reproduciendo… Pulsa Espacio al comienzo de cada línea.'; }
    catch { status.textContent = 'No se pudo reproducir el archivo de audio.'; }
  });
  $('pauseBtn').addEventListener('click', () => { audio.pause(); $('pauseBtn').blur(); });
  $('markBtn').addEventListener('click', () => { markLine(); $('markBtn').blur(); });
  $('resetBtn').addEventListener('click', () => {
    audio.pause();
    audio.currentTime = 0;
    marks = [];
    nextLine = 0;
    displayTime();
    refresh();
    status.textContent = 'Sincronización reiniciada. Ya puedes empezar desde el principio.';
    $('resetBtn').blur();
  });
  $('undoBtn').addEventListener('click', () => {
    const previous = marks.pop();
    if (previous) { nextLine = Math.max(0, nextLine - 1); refresh(); status.textContent = 'Se ha deshecho la última marca.'; }
  });
  $('downloadBtn').addEventListener('click', () => {
    if (!marks.length) return;
    const lrc = marks.map(m => `${formatTime(m.time)}${m.text}`).join('\n') + '\n';
    const blob = new Blob([lrc], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const baseName = (audioFile.files[0]?.name || 'letra').replace(/\.[^.]+$/, '');
    a.href = url; a.download = `${baseName}.lrc`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
    status.textContent = 'Archivo LRC descargado.';
  });
  // Captura Espacio antes que los botones del navegador. Si se está escribiendo
  // dentro de un campo de texto, deja que Espacio escriba normalmente.
  window.addEventListener('keydown', event => {
    if (event.code !== 'Space' || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    const target = event.target;
    if (target && (target.isContentEditable || ['TEXTAREA','INPUT','SELECT'].includes(target.tagName))) return;
    if (!audio.src) return;

    event.preventDefault();
    event.stopPropagation();
    if (audio.paused) {
      audio.play().catch(() => {
        status.textContent = 'No se pudo reproducir el audio. Comprueba que el archivo sea compatible.';
      });
    } else {
      markLine();
    }
  }, true);
  audio.addEventListener('timeupdate', displayTime);
  audio.addEventListener('seeked', displayTime);
  audio.addEventListener('loadedmetadata', displayTime);
  audio.addEventListener('ended', () => { status.textContent = 'La canción ha terminado.'; });
  audio.addEventListener('play', refresh);
  audio.addEventListener('pause', refresh);
  refresh();
})();