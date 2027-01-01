#!/usr/bin/env node
/*
  v1.43.0 จุดพักใจ — บีบอัดพร็อพ 3 มิติจาก Blender (scripts/calm/blender/build_props.py)
    node scripts/calm/optimize-props.mjs <calm-props.glb>
  → public/assets/calm/calm-props.<hash>.glb (weld · quantize · meshopt) + public/assets/calm/props.json { url, props, triangles, bytes }
*/
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, quantize, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.resolve(process.argv[2] || 'calm-props.glb');
const OUT = path.join(ROOT, 'public', 'assets', 'calm');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(SRC);
await doc.transform(dedup(), prune(), weld(), quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeColor: 8 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
const buf = Buffer.from(await io.writeBinary(doc));
const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 10);
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(OUT)) if (/^calm-props\.[0-9a-f]+\.glb$/.test(f)) fs.unlinkSync(path.join(OUT, f));
const name = `calm-props.${hash}.glb`;
fs.writeFileSync(path.join(OUT, name), buf);
const props = []; let tris = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  let t = 0; for (const p of mesh.listPrimitives()) { const idx = p.getIndices(); t += (idx ? idx.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
  props.push({ name: node.getName(), triangles: t }); tris += t;
}
fs.writeFileSync(path.join(OUT, 'props.json'), JSON.stringify({ url: `/assets/calm/${name}`, bytes: buf.length, triangles: tris, props }, null, 1));
console.log(`calm props: ${props.length} · ${tris} tris · ${(buf.length / 1024).toFixed(1)} KB → ${name}`);
