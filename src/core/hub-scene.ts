import Phaser from 'phaser';
import { attendanceOf, type Attendance } from './attendance';
import { playableMission } from './dimensions';
import { AVATAR_ORIGIN, avatarPicture } from './avatar-art';
import { currentPlayer } from './current-player';
import { isDemo } from './game-storage';
import { addMapText, drawCampus, type Campus } from './hub-art';
import { HUB, PLAYER_FEET, VIEW, besidePortal, isAtFinalPortal, portalAt, walls } from './hub-map';
import { missions } from './missions';
import { DEFAULT_AVATAR } from './player';
import { playerProgress } from './player-progress';
import { formatAura } from './progress';
import { addMovement } from './movement';
import { SCREEN } from './screen';
import { showing } from './showing';

const WALKING_SPEED = 210;

/** The campus map that connects every Dimension. */
export class HubScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private attendance!: Attendance;
  private campus!: Campus;
  private direction!: () => Phaser.Math.Vector2;
  /** True once another scene has been chosen, so two can't start together. */
  private leaving = false;

  constructor() {
    super('hub');
  }

  /** The player appears at `at`, or beside the Portal of the Dimension they came `from`. */
  create({ from, at }: { from?: string; at?: { x: number; y: number } }): void {
    this.leaving = false;
    const { aura, won } = playerProgress.read();
    this.attendance = attendanceOf(missions, won);
    this.campus = drawCampus(this, this.attendance);

    const { nickname = '', avatar = DEFAULT_AVATAR } = currentPlayer.read() ?? {};
    const start = at ?? besidePortal(from);
    this.player = this.physics.add
      .sprite(start.x, start.y, avatarPicture(this, avatar))
      .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y)
      .setCollideWorldBounds(true);
    this.player.body?.setSize(PLAYER_FEET.width, PLAYER_FEET.height, false).setOffset(4, 24);
    if (nickname) this.addNickname(nickname);

    const solid = walls().map(({ x, y, width, height }) => {
      const wall = this.add.zone(x, y, width, height);
      this.physics.add.existing(wall, true);
      return wall;
    });
    this.physics.add.collider(this.player, solid);
    this.physics.world.setBounds(0, 0, HUB.width, HUB.height);

    this.cameras.main.setBounds(VIEW.x, VIEW.y, VIEW.width, VIEW.height).startFollow(this.player, true, 0.15, 0.15);
    this.cameras.main.centerOn(start.x, start.y);

    this.direction = addMovement(this);
    if (!from && !at) this.showHowToMove();

    const auraLabel = this.addLabel(12, 12, `Aura ${formatAura(aura)}`, 24).setColor('#ffd84d');
    this.addLabel(auraLabel.x + auraLabel.width + 8, 12, `Attendance ${this.attendance.percent}%`, 24);
    if (this.attendance.isEnough) {
      this.addLabel(12, 72, 'The Final Portal is open!', 20).setColor('#7df9c9');
    }

    this.addButton(12, 'Cards and Titles', 'C', 'collection');
    this.addButton(72, 'Change player', 'P', 'choose-player');
    this.addButton(132, 'Leaderboard', 'L', 'leaderboard');

    showing(this, {
      scene: 'hub',
      aura: String(aura),
      attendance: `${this.attendance.won}/${this.attendance.playable}`,
      nickname,
      avatar,
    });
  }

  /** Only on arrival, because it would cover the player beside the lowest Portals. */
  private showHowToMove(): void {
    const howToMove = this.sys.game.device.input.touch
      ? 'Drag, or use arrow keys, to walk'
      : 'Arrow keys or WASD to walk';
    this.addLabel(SCREEN.width / 2, SCREEN.height - 12, `${howToMove}. Step into a Portal.`, 18).setOrigin(0.5, 1);
  }

  /** Keeps the nickname under the player's feet. */
  private addNickname(nickname: string): void {
    const label = addMapText(this, 0, 0, nickname, 16).setDepth(HUB.height + 1);
    // After the player has moved, so the nickname doesn't trail behind.
    const follow = () => {
      const { width } = label;
      const x = Phaser.Math.Clamp(this.player.x, VIEW.x + width / 2, VIEW.x + VIEW.width - width / 2);
      label.setPosition(x, this.player.y + 20);
    };
    follow();
    this.events.on('postupdate', follow);
    this.events.once('shutdown', () => this.events.off('postupdate', follow));
  }

  /** Opens another scene by touch or by key, and tells it where to bring the player back to. */
  private addButton(y: number, label: string, key: string, scene: 'collection' | 'choose-player' | 'leaderboard'): void {
    const open = () => {
      if (this.leaving) return;
      this.leaving = true;
      this.scene.start(scene, { at: { x: this.player.x, y: this.player.y } });
    };
    this.addLabel(SCREEN.width - 12, y, `${label} (${key})`, 24)
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', open);
    // On release, so holding the key can't type into the next screen.
    this.input.keyboard?.addKey(key).on('up', ({ shiftKey }: Phaser.Input.Keyboard.Key) => {
      const isCue = isDemo && shiftKey; // Shift+P, pressed a little early
      if (!isCue) open();
    });
  }

  /** Text that stays in place while the camera moves. */
  private addLabel(x: number, y: number, text: string, size: number): Phaser.GameObjects.Text {
    return this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: `${size}px`,
        color: '#ffffff',
        backgroundColor: '#160c2ecc',
        padding: { x: 14, y: 13 },
      })
      .setScrollFactor(0)
      .setDepth(1000);
  }

  override update(time: number): void {
    if (this.leaving) return;
    this.campus.revealPlayer(this.player);

    const direction = this.direction();
    this.player.setVelocity(direction.x * WALKING_SPEED, direction.y * WALKING_SPEED);
    const walking = direction.lengthSq() > 0;
    this.player.setAngle(walking ? Math.sin(time / 70) * 5 : 0).setDepth(this.player.y);
    if (direction.x !== 0) this.player.setFlipX(direction.x < 0);

    if (this.attendance.isEnough && isAtFinalPortal(this.player)) {
      this.leaving = true;
      this.scene.start('graduation');
      return;
    }

    const portal = portalAt(this.player);
    if (portal) {
      this.leaving = true;
      const mission = playableMission(portal.id, missions);
      if (mission) this.scene.start('how-to-play', { mission });
      else this.scene.start('under-construction', { dimension: portal });
    }
  }
}
