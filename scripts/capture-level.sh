#!/usr/bin/env bash
set -euo pipefail

# Uso: bash scripts/capture-level.sh [LEVEL 0..9] [OUT_PATH] [MODE: replay|spawn]
LEVEL="${1:-0}"
OUT_PATH="${2:-.aistudio/artifacts/computer_use/level-${LEVEL}.png}"
MODE="${3:-replay}"
URL="http://localhost:3000/?level=${LEVEL}"

mkdir -p "$(dirname "$OUT_PATH")"
trap 'playwright-cli close >/dev/null 2>&1 || true' EXIT

playwright-cli open --browser chromium "$URL" >/dev/null
playwright-cli resize 1440 900 >/dev/null

# Aguarda o motor 3D expor window.__WORLD_TALES__
playwright-cli run-code "async (page) => {
  await page.waitForFunction(() => Boolean(window.__WORLD_TALES__), { timeout: 20000 });
}" >/dev/null

if [ "$MODE" = "spawn" ]; then
  STATE=$(playwright-cli eval "() => {
    const g = window.__WORLD_TALES__;
    g.freeze();
    g.resetForReplay();
    g.setLevel(${LEVEL});
    g.stepFrames(2);
    g.renderNow();
    return JSON.stringify(g.getState());
  }")
else
  # Partida gravada determinística adaptada para World Tales:
  # curva (W -> W+D -> aproximação), golpes de vento e acerto confirmado em c_bosque_1 (Gota Brisa).
  STATE=$(playwright-cli eval "() => {
    const g = window.__WORLD_TALES__;
    g.freeze();
    g.resetForReplay();
    g.setLevel(${LEVEL});

    // Fase 1: começa caminhando em frente (0.35s)
    g.setInput({ keys: ['KeyW'], joystickX: 0, joystickY: 0 });
    g.stepFrames(21);

    // Fase 2: curva para a direita rumo à Gota Brisa (0.75s)
    g.setInput({ keys: ['KeyW', 'KeyD'] });
    g.stepFrames(45);

    // Fase 3: primeiro golpe de vento em movimento durante a curva
    g.triggerAttack();
    g.stepFrames(14);
    g.setInput({ keys: [] });

    // Fase 4: fecha distância em curva suave até entrar no alcance corpo a corpo de c_bosque_1
    const initialHp = (g.getState().creatureHps.find(c => c.id === 'c_bosque_1') || {}).hp;
    for (let i = 0; i < 180; i++) {
      const s = g.getState();
      const target = s.creatureHps.find(c => c.id === 'c_bosque_1');
      if (!target) break;
      const dx = target.x - s.playerX;
      const dz = target.z - s.playerZ;
      const dist = Math.hypot(dx, dz);
      if (dist <= 2.35) break;
      g.setInput({ keys: [], joystickX: dx / dist, joystickY: dz / dist });
      g.stepFrames(1);
    }
    g.setInput({ keys: [], joystickX: 0, joystickY: 0 });

    // Fase 5: espera recarga curta (se houver) e dispara o golpe que acerta a Gota Brisa
    for (let attempt = 0; attempt < 6; attempt++) {
      const s = g.getState();
      const target = s.creatureHps.find(c => c.id === 'c_bosque_1');
      if (target) {
        const dx = target.x - s.playerX;
        const dz = target.z - s.playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.01) {
          g.setInput({ joystickX: dx / dist, joystickY: dz / dist });
          g.stepFrames(2);
          g.setInput({ joystickX: 0, joystickY: 0 });
        }
      }
      g.triggerAttack();
      g.stepFrames(4);
      const curHp = (g.getState().creatureHps.find(c => c.id === 'c_bosque_1') || {}).hp;
      if (curHp < initialHp) {
        break;
      }
      g.stepFrames(16);
    }

    // Congela exatamente no arco de vento + explosão de acerto
    const finalState = g.getState();
    const finalHp = (finalState.creatureHps.find(c => c.id === 'c_bosque_1') || {}).hp;
    g.setLevel(${LEVEL});
    g.renderNow();
    return JSON.stringify({ initialHp, finalHp, hitConfirmed: finalHp < initialHp, ...finalState });
  }")
fi

sleep 0.25
playwright-cli screenshot --filename="$OUT_PATH" >/dev/null
echo "LEVEL=${LEVEL} MODE=${MODE} OUT=${OUT_PATH}"
echo "STATE=${STATE}"
