import * as THREE from 'three';

function smokeTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  for (let i = 0; i < 20; i++) {
    const angle = i * 2.4;
    const radius = 16 * Math.sqrt(i / 20);
    const x = 48 + Math.cos(angle) * radius;
    const y = 48 + Math.sin(angle) * radius * 1.2;
    const size = 14 + 9 * (1 + Math.cos(i * 1.75)) / 2;
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
    gradient.addColorStop(0, 'rgba(255,255,255,.42)');
    gradient.addColorStop(.42, 'rgba(255,255,255,.23)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(x - size, y - size, 2 * size, 2 * size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createChimneySmoke(stack) {
  const emitter = new THREE.Group();
  emitter.name = 'Chimney smoke';
  emitter.position.y = stack.geometry.parameters.height / 2 + .35;
  stack.add(emitter);

  const texture = smokeTexture(), puffs = [], count = 18, lifetime = 4.8;
  const tint = new THREE.Color(0xbfc1bf);
  for (let i = 0; i < count; i++) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: texture, transparent: true, depthWrite: false, opacity: 0,
    }));
    sprite.raycast = () => {};
    emitter.add(sprite);
    puffs.push({ sprite, age: -lifetime * i / count, x: 0, z: 0, seed: 2.4 * i });
  }

  return function stepSmoke(dt, wind, windFrom, night) {
    const drift = 1.15 * Math.tanh(wind / 3);
    const dx = -Math.sin(windFrom) * drift, dz = -Math.cos(windFrom) * drift;
    for (const puff of puffs) {
      puff.age += dt;
      if (puff.age >= lifetime) {
        puff.age %= lifetime;
        puff.x = puff.z = 0;
        puff.seed += 1.61;
      }
      const { age, seed, sprite } = puff;
      sprite.visible = age >= 0;
      if (!sprite.visible) continue;
      const t = age / lifetime;

      const pickup = 1 - Math.exp(-age * 1.1);
      puff.x += dx * pickup * dt;
      puff.z += dz * pickup * dt;
      const curl = (.045 + .21 * t) * pickup;
      const lip = Math.cos(seed) >= 0 ? .28 : -.28;
      sprite.position.set(lip * Math.exp(-age * .95) + puff.x + curl * Math.sin(age * 1.2 + seed),
        age * (.58 + .026 * Math.sin(seed)), puff.z + curl * Math.cos(age * 1.05 + seed));
      const size = .32 + .29 * age;
      sprite.scale.set(size, size * 1.16, 1);
      sprite.material.rotation = seed + .16 * age * Math.sin(seed);
      sprite.material.opacity = .33 * Math.min(1, age / .32) * (1 - t) ** 1.25;
      sprite.material.color.copy(tint).multiplyScalar(1 - .82 * night);
    }
  };
}
