import Phaser from 'phaser';
import { attendanceOf, type Attendance } from './attendance';
import { playableMission } from './dimensions';
import { AVATAR, AVATAR_ORIGIN, avatarPicture, walkingStep } from './avatar-art';
import { Button } from './button';
import { currentPlayer } from './current-player';
import { isDemo } from './game-storage';
import { addMapText, drawCampus, type Campus } from './hub-art';
import { HUB, PLAYER_FEET, VIEW, besidePortal, isAtFinalPortal, portalAt, walls } from './hub-map';
import { COLOURS } from './look';
import { missions } from './missions';
import { DEFAULT_AVATAR, type AvatarId } from './player';
import { playerProgress } from './player-progress';
import { formatAura } from './progress';
import { addMovement } from './movement';
import { CARDS_BUTTON, HUB_BAR, PLAYER_BUTTON, SCREEN, type ButtonSpot } from './screen';
import { showing } from './showing';
import { Pill } from './text';

const WALKING_SPEED = 210;
/** Above everything on the map. */
const LABEL_DEPTH = 1000;

/** The campus map that connects every Dimension. */
export class HubScene extends Phaser.Scene {
  private player!: Phaser.Physics.Arcade.Sprite;
  private avatar!: AvatarId;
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
    this.avatar = avatar;
    const start = at ?? besidePortal(from);
    this.player = this.physics.add
      .sprite(start.x, start.y, avatarPicture(this, avatar))
      .setOrigin(AVATAR_ORIGIN.x, AVATAR_ORIGIN.y)
      .setCollideWorldBounds(true);
    this.player.body
      ?.setSize(PLAYER_FEET.width, PLAYER_FEET.height, false)
      .setOffset((AVATAR.width - PLAYER_FEET.width) / 2, AVATAR.height * AVATAR_ORIGIN.y - PLAYER_FEET.height / 2);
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

    const auraLabel = this.addLabel(14, HUB_BAR.top, `Aura ${formatAura(aura)}`, COLOURS.yellow);
    const attendanceLabel = this.addLabel(auraLabel.nextX, HUB_BAR.top, `Attendance ${this.attendance.percent}%`);
    if (this.attendance.isEnough) this.addLabel(attendanceLabel.nextX, HUB_BAR.top, 'Final Portal open!', COLOURS.mint);

    this.addButton(CARDS_BUTTON, 'Cards', 'C', 'collection');
    this.addButton(PLAYER_BUTTON, 'Player', 'P', 'choose-player');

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
    const label = this.addLabel(0, SCREEN.height - HUB_BAR.height - 10, `${howToMove}. Step into a Portal.`);
    label.setX((SCREEN.width - label.width) / 2);
  }

  /** Keeps the nickname under the player's feet. */
  private addNickname(nickname: string): void {
    const label = addMapText(this, 0, 0, nickname, 15).setDepth(HUB.height + 1);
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
  private addButton(spot: ButtonSpot, label: string, key: string, scene: 'collection' | 'choose-player'): void {
    const open = () => {
      if (this.leaving) return;
      this.leaving = true;
      this.scene.start(scene, { at: { x: this.player.x, y: this.player.y } });
    };
    new Button(this, { ...spot, label: `${label} [${key}]`, isMain: scene === 'collection', textSize: 19, onPress: open })
      .setScrollFactor(0)
      .setDepth(LABEL_DEPTH);
    // On release, so holding the key can't type into the next screen.
    this.input.keyboard?.addKey(key).on('up', ({ shiftKey }: Phaser.Input.Keyboard.Key) => {
      const isCue = isDemo && shiftKey; // Shift+P, pressed a little early
      if (!isCue) open();
    });
  }

  /** Text that stays in place while the camera moves. */
  private addLabel(x: number, y: number, text: string, colour: number = COLOURS.cream): Pill {
    return new Pill(this, x, y, text, { size: 19, height: HUB_BAR.height, colour }).setScrollFactor(0).setDepth(LABEL_DEPTH);
  }

  override update(time: number): void {
    if (this.leaving) return;
    this.campus.revealPlayer(this.player);
    this.campus.clearTopBar(this.cameras.main.scrollY);

    const direction = this.direction();
    this.player.setVelocity(direction.x * WALKING_SPEED, direction.y * WALKING_SPEED);
    const walking = direction.lengthSq() > 0;
    this.player
      .setTexture(avatarPicture(this, this.avatar, { step: walkingStep(time, walking) }))
      .setAngle(walking ? Math.sin(time / 70) * 2 : 0)
      .setDepth(this.player.y);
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
