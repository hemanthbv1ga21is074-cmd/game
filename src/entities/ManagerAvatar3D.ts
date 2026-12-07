import * as THREE from 'three';
import { getManagerFaceSrc, getManagerPortraitSrc, ManagerProfile } from '../config/managers';

export class ManagerAvatar3D {
  public root = new THREE.Group();
  public position = new THREE.Vector3();
  public heading = 0;

  private bodyGroup = new THREE.Group();
  private leftArmPivot = new THREE.Group();
  private rightArmPivot = new THREE.Group();
  private leftLegPivot = new THREE.Group();
  private rightLegPivot = new THREE.Group();
  private leftArmMesh!: THREE.Mesh;
  private rightArmMesh!: THREE.Mesh;
  private leftLegMesh!: THREE.Mesh;
  private rightLegMesh!: THREE.Mesh;
  private torsoMesh!: THREE.Mesh;
  private yokeMesh!: THREE.Mesh;
  private tieMesh!: THREE.Mesh;
  private headMesh!: THREE.Mesh;
  private hairCap!: THREE.Mesh;
  private shadesMesh!: THREE.Group;
  private beardMesh!: THREE.Mesh;
  private activeRing!: THREE.Mesh;
  private nameSprite!: THREE.Sprite;

  private walkPhase = 0;
  private shoveAnim = 0;

  constructor(public profile: ManagerProfile) {
    this.position.set(profile.spawnPos[0], 0, profile.spawnPos[1]);
    this.buildMesh();
    this.rebuildAppearance(profile);
    this.syncTransform();
  }

  private buildMesh(): void {
    // Soft grounded contact shadow + active GTA aura ring
    const contactShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 24),
      new THREE.MeshBasicMaterial({ color: 0x050810, transparent: true, opacity: 0.42 })
    );
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.02;
    this.root.add(contactShadow);

    this.activeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.72, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.position.y = 0.03;
    this.root.add(this.activeRing);

    this.root.add(this.bodyGroup);

    // Sculpted Capsule Legs + Sneakers
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.2 });

    const legGeo = new THREE.CapsuleGeometry(0.115, 0.44, 6, 12);
    const shoeGeo = new THREE.CapsuleGeometry(0.085, 0.14, 4, 10);
    shoeGeo.rotateX(Math.PI / 2);

    this.leftLegMesh = new THREE.Mesh(legGeo, pantsMat);
    this.leftLegMesh.position.y = -0.34;
    this.leftLegMesh.castShadow = true;
    const leftShoe = new THREE.Mesh(shoeGeo, shoeMat);
    leftShoe.position.set(0, -0.68, 0.05);
    this.leftLegPivot.position.set(-0.14, 0.76, 0);
    this.leftLegPivot.add(this.leftLegMesh, leftShoe);

    this.rightLegMesh = new THREE.Mesh(legGeo, pantsMat.clone());
    this.rightLegMesh.position.y = -0.34;
    this.rightLegMesh.castShadow = true;
    const rightShoe = new THREE.Mesh(shoeGeo, shoeMat);
    rightShoe.position.set(0, -0.68, 0.05);
    this.rightLegPivot.position.set(0.14, 0.76, 0);
    this.rightLegPivot.add(this.rightLegMesh, rightShoe);
    this.bodyGroup.add(this.leftLegPivot, this.rightLegPivot);

    // Tapered Athletic Torso (wider shoulders, narrower waist)
    this.torsoMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.23, 0.68, 16),
      new THREE.MeshStandardMaterial({ color: 0xe8e3d7, roughness: 0.48 })
    );
    this.torsoMesh.scale.set(1.15, 1, 0.68);
    this.torsoMesh.position.set(0, 1.1, 0);
    this.torsoMesh.castShadow = true;
    this.bodyGroup.add(this.torsoMesh);

    // Shoulder Yoke / Collar Trim
    this.yokeMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.295, 0.275, 0.22, 16),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45 })
    );
    this.yokeMesh.scale.set(1.16, 1, 0.7);
    this.yokeMesh.position.set(0, 1.33, 0);
    this.bodyGroup.add(this.yokeMesh);

    // Center placket / tie accent
    this.tieMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.38, 0.04),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 })
    );
    this.tieMesh.position.set(0, 1.12, 0.19);
    this.bodyGroup.add(this.tieMesh);

    // Sculpted Neck
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd99b66, roughness: 0.52 });
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 12), skinMat);
    neck.position.set(0, 1.49, 0);
    this.bodyGroup.add(neck);

    // Capsule Arms + Hands pivoted at shoulders
    const armGeo = new THREE.CapsuleGeometry(0.085, 0.42, 6, 10);
    const handGeo = new THREE.SphereGeometry(0.075, 10, 10);
    const armMat = new THREE.MeshStandardMaterial({ color: 0xe8e3d7, roughness: 0.5 });

    this.leftArmMesh = new THREE.Mesh(armGeo, armMat);
    this.leftArmMesh.position.y = -0.26;
    this.leftArmMesh.castShadow = true;
    const leftHand = new THREE.Mesh(handGeo, skinMat);
    leftHand.position.y = -0.53;
    this.leftArmPivot.position.set(-0.36, 1.36, 0);
    this.leftArmPivot.add(this.leftArmMesh, leftHand);

    this.rightArmMesh = new THREE.Mesh(armGeo, armMat.clone());
    this.rightArmMesh.position.y = -0.26;
    this.rightArmMesh.castShadow = true;
    const rightHand = new THREE.Mesh(handGeo, skinMat);
    rightHand.position.y = -0.53;
    this.rightArmPivot.position.set(0.36, 1.36, 0);
    this.rightArmPivot.add(this.rightArmMesh, rightHand);
    this.bodyGroup.add(this.leftArmPivot, this.rightArmPivot);

    // Sculpted Head + Real Photo Front Medallion + Hair/Beard + Shades
    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), skinMat);
    headBase.scale.set(0.95, 1.08, 0.96);
    headBase.position.set(0, 1.74, 0);
    headBase.castShadow = true;
    this.bodyGroup.add(headBase);

    // Front-facing crisp photo plane blended smoothly onto face
    this.headMesh = new THREE.Mesh(
      new THREE.CircleGeometry(0.21, 24),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.42 })
    );
    this.headMesh.position.set(0, 1.74, 0.225);
    this.bodyGroup.add(this.headMesh);

    this.hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.248, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52),
      new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.85 })
    );
    this.hairCap.position.set(0, 1.77, -0.02);
    this.bodyGroup.add(this.hairCap);

    // Designer GTA Sunglasses (only shown if no custom/real photo is mapped; both real photos already rock sunglasses!)
    this.shadesMesh = new THREE.Group();
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: 0x050811,
      roughness: 0.1,
      metalness: 0.8,
      clearcoat: 1.0,
    });
    const leftLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.04), lensMat);
    leftLens.position.set(-0.08, 0, 0);
    const rightLens = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.04), lensMat);
    rightLens.position.set(0.08, 0, 0);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.03), lensMat);
    this.shadesMesh.add(leftLens, rightLens, bridge);
    this.shadesMesh.position.set(0, 1.78, 0.232);
    this.shadesMesh.visible = false;
    this.bodyGroup.add(this.shadesMesh);

    this.beardMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.242, 14, 10, 0, Math.PI * 2, Math.PI * 0.58, Math.PI * 0.36),
      new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.88 })
    );
    this.beardMesh.position.set(0, 1.71, -0.01);
    this.bodyGroup.add(this.beardMesh);

    // Sleek Floating Name, Role & Real Portrait Overhead Tag
    this.nameSprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
    this.nameSprite.position.set(0, 2.26, 0);
    this.nameSprite.scale.set(2.05, 0.5, 1);
    this.root.add(this.nameSprite);
  }

  public rebuildAppearance(profile: ManagerProfile): void {
    this.profile = profile;
    const suitColor = new THREE.Color(profile.suitColor);
    const secColor = new THREE.Color(profile.secondaryColor || profile.suitColor);
    const pantsColor = new THREE.Color(profile.pantsColor || '#1e293b');
    const accentColor = new THREE.Color(profile.accentColor);

    (this.torsoMesh.material as THREE.MeshStandardMaterial).color.copy(suitColor);
    (this.yokeMesh.material as THREE.MeshStandardMaterial).color.copy(secColor);
    (this.leftArmMesh.material as THREE.MeshStandardMaterial).color.copy(suitColor);
    (this.rightArmMesh.material as THREE.MeshStandardMaterial).color.copy(suitColor);
    (this.leftLegMesh.material as THREE.MeshStandardMaterial).color.copy(pantsColor);
    (this.rightLegMesh.material as THREE.MeshStandardMaterial).color.copy(pantsColor);
    (this.tieMesh.material as THREE.MeshStandardMaterial).color.copy(secColor);
    (this.activeRing.material as THREE.MeshBasicMaterial).color.copy(accentColor);

    this.hairCap.visible = profile.hairStyle !== 'bald_beard';

    const faceSrc = getManagerFaceSrc(profile);
    const loader = new THREE.TextureLoader();
    loader.load(faceSrc, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      const mat = this.headMesh.material as THREE.MeshStandardMaterial;
      mat.map = tex;
      mat.needsUpdate = true;
    });

    this.renderOverheadBadge(profile);
  }

  private renderOverheadBadge(profile: ManagerProfile): void {
    const canvas = document.createElement('canvas');
    canvas.width = 560;
    canvas.height = 140;
    const ctx = canvas.getContext('2d')!;

    const drawBadge = (avatarImg?: HTMLImageElement) => {
      ctx.clearRect(0, 0, 560, 140);
      ctx.fillStyle = 'rgba(9, 13, 22, 0.88)';
      ctx.beginPath();
      ctx.roundRect(18, 14, 524, 112, 28);
      ctx.fill();

      ctx.strokeStyle = profile.accentColor;
      ctx.lineWidth = 5;
      ctx.stroke();

      if (avatarImg) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(76, 70, 42, 0, Math.PI * 2);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(avatarImg, 34, 28, 84, 84);
        ctx.restore();

        ctx.strokeStyle = profile.accentColor;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(76, 70, 42, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 38px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(profile.name, 136, 64);

      ctx.fillStyle = profile.accentColor;
      ctx.font = '800 22px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(profile.title.toUpperCase(), 136, 100);

      const labelTex = new THREE.CanvasTexture(canvas);
      labelTex.colorSpace = THREE.SRGBColorSpace;
      (this.nameSprite.material as THREE.SpriteMaterial).map = labelTex;
      (this.nameSprite.material as THREE.SpriteMaterial).needsUpdate = true;
    };

    const img = new Image();
    img.onload = () => drawBadge(img);
    img.onerror = () => drawBadge();
    img.src = getManagerPortraitSrc(profile);
  }

  public triggerAttackSwing(): void {
    this.shoveAnim = 1.0;
  }

  public setActiveHighlight(isActive: boolean): void {
    this.activeRing.visible = isActive;
  }

  public updateAnimation(dt: number, speed: number, seated: boolean): void {
    if (this.shoveAnim > 0) {
      this.shoveAnim = Math.max(0, this.shoveAnim - dt * 5.5);
    }

    if (seated) {
      this.bodyGroup.position.y = -0.2;
      this.leftLegPivot.rotation.x = -1.35;
      this.rightLegPivot.rotation.x = -1.35;
      this.leftArmPivot.rotation.x = -0.85;
      this.rightArmPivot.rotation.x = -0.85;
    } else {
      if (speed > 0.35) {
        this.walkPhase += dt * (4.8 + speed * 1.15);
        const swing = Math.sin(this.walkPhase) * 0.68;
        this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.045;
        this.leftLegPivot.rotation.x = swing;
        this.rightLegPivot.rotation.x = -swing;
        this.leftArmPivot.rotation.x = -swing * 0.78;
        this.rightArmPivot.rotation.x = swing * 0.78;
      } else {
        this.bodyGroup.position.y = Math.sin(performance.now() * 0.003) * 0.014;
        this.leftLegPivot.rotation.x *= 0.82;
        this.rightLegPivot.rotation.x *= 0.82;
        this.leftArmPivot.rotation.x *= 0.82;
        this.rightArmPivot.rotation.x *= 0.82;
      }
    }

    if (this.shoveAnim > 0) {
      this.rightArmPivot.rotation.x = -1.45 * Math.sin(this.shoveAnim * Math.PI);
    }

    this.syncTransform();
  }

  public syncTransform(): void {
    this.root.position.copy(this.position);
    this.bodyGroup.rotation.y = this.heading;
  }
}
