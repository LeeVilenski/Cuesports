import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BRIDGE_FLAT_HEIGHT, BRIDGE_MAX_HEIGHT, BRIDGE_V, bridgeFingers, bridgeFit } from './hands';

/** Height above the surface of a hand-local point, for a bridge with its V at `height`. */
function heightOf(p: Vector3, height: number, pitch: number): number {
  const rise = (q: Vector3) => -q.y * Math.sin(pitch) + q.z * Math.cos(pitch);
  return height - rise(BRIDGE_V) + rise(p);
}

describe('the jointed bridge hand', () => {
  const heights = [BRIDGE_FLAT_HEIGHT, 0.06, 0.08, 0.1, BRIDGE_MAX_HEIGHT];

  it('reaches higher than the old rigid hand, and tips the palm further the higher it goes', () => {
    expect(BRIDGE_MAX_HEIGHT).toBeGreaterThan(0.1);
    const pitches = heights.map((h) => bridgeFit(h).pitch);
    expect(pitches[0]).toBe(0);
    for (let i = 1; i < pitches.length; i++) expect(pitches[i]!).toBeGreaterThan(pitches[i - 1]!);
    expect(bridgeFit(BRIDGE_MAX_HEIGHT + 0.02).reached).toBe(false);
  });

  it('puts the fingertip pads on the cloth, keeping the bones their length', () => {
    for (const h of heights) {
      const { pitch } = bridgeFit(h);
      bridgeFingers(h, pitch).forEach((j, i) => {
        const pad = heightOf(j[3], h, pitch);
        // Forefinger, middle and ring bear the hand: the tip's centre one finger radius up (radii
        // 0.0088–0.0102). The little finger may curl up off the cloth on a high bridge.
        if (i < 3) {
          expect(pad).toBeGreaterThan(0.008);
          expect(pad).toBeLessThan(0.0115);
        }
        for (const p of j) expect(heightOf(p, h, pitch)).toBeGreaterThan(0.007);
        const lens = [0, 1, 2].map((k) => j[k + 1]!.distanceTo(j[k]!));
        expect(lens[0]! / lens[1]!).toBeCloseTo(0.044 / 0.027, 3);
        expect(lens[1]! / lens[2]!).toBeCloseTo(0.027 / 0.021, 3);
      });
    }
  });

  it('bends every finger, the joints towards the back of the hand', () => {
    for (const h of heights) {
      const { pitch } = bridgeFit(h);
      for (const j of bridgeFingers(h, pitch)) {
        const chord = j[3].clone().sub(j[0]).normalize();
        const off = j[2].clone().sub(j[0]);
        const bulge = off.addScaledVector(chord, -off.dot(chord));
        expect(bulge.length()).toBeGreaterThan(0.003);
        expect(bulge.z).toBeGreaterThan(0);
      }
    }
  });

  it('stands the fingers up under the V as the bridge rises', () => {
    const ahead = heights.map((h) => bridgeFit(h).ahead);
    expect(ahead[ahead.length - 1]!).toBeLessThan(ahead[0]! - 0.03);
  });
});
