// Tareas periodicas (estado de Minecraft, sorteos, tickets inactivos).
// Cada tarea nunca se ejecuta dos veces al mismo tiempo y sus errores se
// registran sin tumbar el bot.
const tasks = new Map();

function every(name, intervalMs, fn, { runNow = false } = {}) {
  stop(name);
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await fn();
    } catch (error) {
      console.error(`[TAREA ${name}]`, error);
    } finally {
      running = false;
    }
  };
  const timer = setInterval(run, intervalMs);
  timer.unref?.();
  tasks.set(name, timer);
  if (runNow) setTimeout(run, 2000).unref?.();
}

function stop(name) {
  const timer = tasks.get(name);
  if (timer) clearInterval(timer);
  tasks.delete(name);
}

function stopAll() {
  for (const name of [...tasks.keys()]) stop(name);
}

module.exports = { every, stop, stopAll };
