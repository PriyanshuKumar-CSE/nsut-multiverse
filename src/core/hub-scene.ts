import Phaser from 'phaser';
import { playableMission } from './dimensions';
import { PLAYER_ORIGIN, PLAYER_TEXTURE, drawCampus, makePlayerPicture } from './hub-art';
import { HUB, PLAYER_FEET, besidePortal, portalAt, walls } from './hub-map';
import { missions } from './missions';
import { addMovement } from './movement';
import { SCREEN } from './screen';
import { showing } from './showing';

const WALKING_SPEED = 210;

/** The campus map that connects every Dimension. */
export class HubScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private direction!: () => Phaser.Math.Vector2;
  private entering = false;

  constructor() {
    super('hub');
  }

  /** `from` is the Dimension the player has just left, if any. */
  create({ from }: { from?: string }): void {
    this.entering = false;
    drawCampus(this);

    makePlayerPicture(this);
    const start = besidePortal(from);
    this.player = this.physics.add
      .sprite(start.x, start.y, PLAYER_TEXTURE)
      .setOrigin(PLAYER_ORIGIN.x, PLAYER_ORIGIN.y)
      .setCollideWorldBounds(true);
    this.player.body?.setSize(PLAYER_FEET.width, PLAYER_FEET.height, false).setOffset(4, 24);

    const solid = walls().map(({ x, y, width, height }) => {
      const wall = this.add.zone(x, y, width, height);
      this.physics.add.existing(wall, true);
      return wall;
    });
    this.physics.add.collider(this.player, solid);
    this.physics.world.setBounds(0, 0, HUB.width, HUB.height);

    this.cameras.main.setBounds(0, 0, HUB.width, HUB.height).startFollow(this.player, true, 0.15, 0.15);
    this.cameras.main.centerOn(start.x, start.y);

    this.direction = addMovement(this);
    const howToMove = this.sys.game.device.input.touch ? 'Drag a finger, or use arrow keys, to walk' : 'Arrow keys or WASD to walk';
    this.add
      .text(SCREEN.width / 2, 14, `${howToMove}. Step into a Portal.`, {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffffff',
        backgroundColor: '#160c2ecc',
        padding: { x: 12, y: 6 },
      })
      .setOrigin(0.5, 0)
      .setScrollFactor(0)
      .setDepth(1000);

    showing(this, { scene: 'hub' });
  }

  override update(time: number): void {
    if (this.entering) return;

    const direction = this.direction();
    this.player.setVelocity(direction.x * WALKING_SPEED, direction.y * WALKING_SPEED);
    const walking = direction.lengthSq() > 0;
    this.player.setAngle(walking ? Math.sin(time / 70) * 5 : 0).setDepth(this.player.y);
    if (direction.x !== 0) this.player.setFlipX(direction.x < 0);

    const portal = portalAt(this.player);
    if (portal) {
      this.entering = true;
      const mission = playableMission(portal.id, missions);
      if (mission) this.scene.start('how-to-play', { mission });
      else this.scene.start('under-construction', { dimension: portal });
    }
  }
}
