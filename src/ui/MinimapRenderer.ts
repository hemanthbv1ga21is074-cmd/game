import * as THREE from 'three';
import { WorldBuilder } from '../world/WorldBuilder';
import { PhysicsWorld } from '../core/PhysicsWorld';
import { CharacterSwitcher } from '../systems/CharacterSwitcher';
import { VehicleSystem } from '../systems/VehicleSystem';
import { WantedSystem } from '../systems/WantedSystem';
import { MissionSystem } from '../systems/MissionSystem';
import { ChaosPropsSystem } from '../systems/ChaosPropsSystem';

export class MinimapRenderer {
  private ctx: CanvasRenderingContext2D;
  private size = 200;
  private scale = 4.1; // zoomed in for crisp Room 2 cubicle aisle navigation

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  public render(
    playerPos: THREE.Vector3,
    playerHeading: number,
    world: WorldBuilder,
    physics: PhysicsWorld,
    switcher: CharacterSwitcher,
    vehicles: VehicleSystem,
    wanted: WantedSystem,
    missions: MissionSystem,
    chaos: ChaosPropsSystem,
    elapsed: number
  ): void {
    const ctx = this.ctx;
    const half = this.size / 2;
    ctx.clearRect(0, 0, this.size, this.size);

    ctx.fillStyle = '#0c1320';
    ctx.fillRect(0, 0, this.size, this.size);

    ctx.save();
    ctx.translate(half, half);

    const toRadar = (wx: number, wz: number): [number, number] => [
      (wx - playerPos.x) * this.scale,
      (wz - playerPos.z) * this.scale,
    ];

    // 1. Zones
    for (const z of world.zones) {
      const [x1, y1] = toRadar(z.minX, z.minZ);
      const w = (z.maxX - z.minX) * this.scale;
      const h = (z.maxZ - z.minZ) * this.scale;
      ctx.fillStyle = z.mapColor;
      ctx.fillRect(x1, y1, w, h);
    }

    // 2. Walls & Furniture footprints
    ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
    for (const r of physics.wallRects) {
      const [rx, ry] = toRadar(r.x - r.w / 2, r.z - r.d / 2);
      ctx.fillRect(rx, ry, r.w * this.scale, r.d * this.scale);
    }

    // 3. Safe Chai Stall green beacon
    const [sx, sy] = toRadar(world.safeStallPos.x, world.safeStallPos.z);
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.stroke();

    // 4. Undestroyed Printers (small orange squares)
    ctx.fillStyle = '#fb923c';
    for (const pr of chaos.printers) {
      if (pr.destroyed) continue;
      const [px, py] = toRadar(pr.position.x, pr.position.z);
      ctx.fillRect(px - 2.5, py - 2.5, 5, 5);
    }

    // 5. Drivable Vehicles
    for (const v of vehicles.vehicles) {
      if (v.occupantManagerId) continue;
      const [vx, vy] = toRadar(v.position.x, v.position.z);
      ctx.fillStyle = v.mapColor;
      ctx.fillRect(vx - 3, vy - 3, 6, 6);
    }

    // 6. Other Playable Managers
    switcher.characters.forEach((ch, idx) => {
      if (idx === switcher.activeIndex) return;
      const [mx, my] = toRadar(ch.avatar.position.x, ch.avatar.position.z);
      ctx.fillStyle = ch.avatar.profile.accentColor;
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });

    // 7. HR Pursuers (flashing red/blue dots)
    const flashRed = Math.floor(elapsed * 6) % 2 === 0;
    for (const p of wanted.pursuers) {
      const [hx, hy] = toRadar(p.position.x, p.position.z);
      ctx.fillStyle = flashRed ? '#ff4d5a' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Mission Start Blips (when in free roam)
    if (!missions.activeMission) {
      ctx.font = '900 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of missions.triggers) {
        const [tx, ty] = toRadar(t.startPos.x, t.startPos.z);
        const cx = Math.max(-half + 12, Math.min(half - 12, tx));
        const cy = Math.max(-half + 12, Math.min(half - 12, ty));
        ctx.fillStyle = t.completed ? '#475569' : '#f5b942';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#090d16';
        ctx.fillText(t.code, cx, cy + 0.5);
      }
    } else if (missions.currentWaypoint) {
      // Clamped Golden Waypoint Beacon
      const [wx, wy] = toRadar(missions.currentWaypoint.x, missions.currentWaypoint.z);
      const dist = Math.hypot(wx, wy);
      const maxR = half - 11;
      const cx = dist > maxR ? (wx / dist) * maxR : wx;
      const cy = dist > maxR ? (wy / dist) * maxR : wy;

      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // 9. Translucent GTA V Camera/Look FOV Cone + Player Directional Arrow at Center
    ctx.save();
    ctx.rotate(-playerHeading + Math.PI);

    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
    coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 44, -Math.PI * 0.72, -Math.PI * 0.28);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -8.5);
    ctx.lineTo(6.5, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6.5, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
