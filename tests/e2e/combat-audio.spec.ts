import { test,expect } from '@playwright/test';
test('desbloquea audio por gesto y reproduce un buffer real por disparo confirmado',async({page},info)=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?map=corporate-floor-practice&renderer=webgl2');
  await expect(page.getByRole('button',{name:/Entrar a la oficina/})).toBeEnabled({timeout:30000});
  const state=()=>page.evaluate(()=>window.__officeDebug!.snapshot());
  expect((await state()).audio.state).toBe('locked');
  await page.getByRole('button',{name:/Entrar a la oficina/}).click();
  await expect.poll(async()=>(await state()).audio.bufferReady).toBe(true);
  expect((await state()).audio.state).toBe('running');expect((await state()).audio.duration).toBeCloseTo(0.6,2);
  await expect.poll(async()=>(await state()).combat.state).toBe('Idle');
  await page.mouse.down();await expect.poll(async()=>(await state()).audio.shotsStarted).toBe(1);
  const tick=(await state()).tick;await expect.poll(async()=>(await state()).tick).toBeGreaterThan(tick+12);
  expect((await state()).audio.shotsStarted).toBe(1);expect((await state()).combat.shots).toBe(1);
  await page.mouse.up();await expect.poll(async()=>(await state()).combat.fireHeld).toBe(false);
  await expect.poll(async()=>(await state()).audio.activeVoices).toBe(0);
  expect((await state()).audio.lastMix).toEqual({gain:1,pan:0});
  await page.keyboard.press('Escape');await page.getByRole('button',{name:/Continuar recorrido/}).click();
  await expect.poll(async()=>(await state()).locked).toBe(true);
  await page.mouse.down();await expect.poll(async()=>(await state()).audio.shotsStarted).toBe(2);await page.mouse.up();
  const pool=await page.evaluate(async modulePath=>{
    const {CombatAudio}=await import(modulePath), audio=await CombatAudio.load();
    try {
      await audio.unlock();
      for(let i=0;i<20;i++)audio.fire({x:0,y:0,z:0},{x:0,y:0,z:0},0,true);
      const during=audio.snapshot();await new Promise(resolve=>setTimeout(resolve,(during.duration + 0.1) * 1000));
      return {during,after:audio.snapshot()};
    } finally {audio.dispose();}
  },'/src/game/combat-audio.ts');
  expect(pool.during.activeVoices).toBe(12);expect(pool.during.stolenVoices).toBe(8);expect(pool.after.activeVoices).toBe(0);
  await info.attach('audio-voices.json',{body:JSON.stringify(pool,null,2),contentType:'application/json'});
  await info.attach('combat-audio.json',{body:JSON.stringify((await state()).audio,null,2),contentType:'application/json'});
  expect(errors).toEqual([]);
});
