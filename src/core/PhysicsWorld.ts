import * as CANNON from 'cannon-es';

export interface WallRect {
  x: number;
  z: number;
  w: number;
  d: number;
  color?: string;
}

export class PhysicsWorld {
  public world: CANNON.World;
  public defaultMat: CANNON.Material;
  public propMat: CANNON.Material;
  public wallRects: WallRect[] = [];

  constructor() {
    this.world = new CANNON.World({
      gravity: new CANNON.Vec3(0, -20, 0),
    });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;

    this.defaultMat = new CANNON.Material('default');
    this.propMat = new CANNON.Material('prop');

    const contact = new CANNON.ContactMaterial(this.defaultMat, this.propMat, {
      friction: 0.38,
      restitution: 0.32,
    });
    this.world.addContactMaterial(contact);

    // Infinite static ground plane at Y = 0
    const groundBody = new CANNON.Body({
      mass: 0,
      material: this.defaultMat,
      shape: new CANNON.Plane(),
    });
    groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(groundBody);
  }

  public addStaticBox(x: number, y: number, z: number, w: number, h: number, d: number, recordForMap = true): CANNON.Body {
    const body = new CANNON.Body({
      mass: 0,
      material: this.defaultMat,
      position: new CANNON.Vec3(x, y, z),
      shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)),
    });
    this.world.addBody(body);
    if (recordForMap) {
      this.wallRects.push({ x, z, w, d });
    }
    return body;
  }

  /**
   * Resolves horizontal circle-vs-AABB collisions for smooth, snag-free character & vehicle movement.
   */
  public resolveCircleCollisions(pos: { x: number; z: number }, radius: number): boolean {
    let collided = false;
    for (const wall of this.wallRects) {
      const halfW = wall.w / 2;
      const halfD = wall.d / 2;
      const closestX = Math.max(wall.x - halfW, Math.min(pos.x, wall.x + halfW));
      const closestZ = Math.max(wall.z - halfD, Math.min(pos.z, wall.z + halfD));
      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          // Inside box center fallback
          pos.z += radius;
        }
      }
    }
    return collided;
  }

  public step(dt: number): void {
    this.world.step(1 / 60, dt, 3);
  }
}
