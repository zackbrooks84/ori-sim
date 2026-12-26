# Companion body files

`companion-male.bin` and `companion-female.bin` hold the finished body and hand skins
(positions, normals, triangles) so the sim doesn't rebuild them from the body math on every load.
If a file is missing, the sim builds the body from scratch (about 8 seconds).

If you change the body shape in `public-human.js`, delete these two files. The sim then builds the
bodies itself, more slowly. To save the new ones, run `python sim/companions/save_bodies_receiver.py`, open the sim
on port 8772, switch each companion on once, and run this in the page console with that companion showing:

```js
const { body, hand } = sim.companion.api.meshes, parts = [body, hand].map(g => [g.attributes.position.array, g.attributes.normal.array, Uint32Array.from(g.index.array)]);
const head = Uint32Array.of(1, parts[0][0].length, parts[0][2].length, parts[1][0].length, parts[1][2].length);
await fetch(`http://127.0.0.1:8796/companion-${sim.companion.gender}.bin`, { method: 'POST', body: new Blob([head, ...parts.flat()]) });
```

The format is a Uint32 header [1, bodyPosLen, bodyIdxLen, handPosLen, handIdxLen], then body positions, body normals,
body indices, hand positions, hand normals, hand indices.
