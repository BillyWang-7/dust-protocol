/* A fixed game clock. UI/rendering can run faster or slower without changing motion or timer steps. */
function createSimulationClock({hz=60,maxSteps=12}={}) {
  const step=1/hz;
  let debt=0, dropped=0, tick=0;
  return {
    advance(seconds, simulate) {
      if (!(seconds>0) || !Number.isFinite(seconds)) return 0;
      const total=debt+seconds, maxDebt=step*maxSteps;
      debt=Math.min(total,maxDebt);
      dropped+=Math.max(0,total-maxDebt);
      let steps=0;
      while (debt+1e-9>=step && steps<maxSteps) {
        debt=Math.max(0,debt-step);tick++;steps++;
        if(simulate(step)===false){debt=0;break;}
      }
      return steps;
    },
    reset(){debt=0;},
    snapshot(){return {hz,tick,debt,dropped};}
  };
}
const simulationClock=createSimulationClock();

const timers = [];
function later(delay, fn) { timers.push({ t: G.time + delay, fn }); }
function processTimers() {
  for (let i = timers.length - 1; i >= 0; i--) {
    if (G.time >= timers[i].t) {
      const fn = timers[i].fn;
      timers.splice(i, 1);
      try { fn(); } catch (e) { console.error(e); }
    }
  }
}
