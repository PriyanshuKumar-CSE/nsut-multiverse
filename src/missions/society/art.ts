import type Phaser from 'phaser';
import { makeInkPicture } from '../../core/picture';
import { COLOURS as C, css } from '../../core/look';

export const caps = [C.mint, C.coral, 0xd58aff, C.yellow, 0x85caff];
export function drawMoles(scene: Phaser.Scene) {
  caps.forEach((colour, i) =>
    makeInkPicture(scene, 'society-mole-' + i, 120, 96, (g) => {
      function oval(x: number, y: number, w: number, h: number, fill: string) {
        g.fillStyle = fill;
        g.beginPath();
        g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
        g.fill();
      }
      const brown = '#995035',
        ink = css(C.deep);
      for (const x of [21, 99]) {
        oval(x, 36, 13, 14, brown);
        oval(x, 36, 8, 8, '#ffac8e');
      }
      oval(60, 55, 45, 40, brown);
      oval(60, 27, 43, 23, css(colour));
      oval(60, 32, 48, 6, css(colour));
      for (const x of [41, 79]) {
        if (i === 0 || i === 4) {
          g.lineWidth = 3;
          g.strokeStyle = ink;
          g.beginPath();
          g.arc(x, 50, 13, 0, Math.PI * 2);
          g.stroke();
        }
        oval(x, 50, 5, 7, ink);
        oval(x - 1, 48, 2, 2, 'white');
      }
      if (i === 1) for (const x of [15, 105]) oval(x, 49, 8, 15, ink);
      g.fillStyle = css(C.cream);
      g.fillRect(55, 72, 10, 11);
      oval(60, 67, 20, 10, '#ffbe89');
      oval(60, 61, 9, 6, ink);
      for (const x of [26, 94]) oval(x, 80, 11, 8, '#ffbe89');
    }),
  );
  makeInkPicture(scene, 'society-hammer', 88, 86, (g) => {
    g.translate(34, 30);
    g.rotate(-0.72);
    g.fillStyle = '#db8641';
    g.fillRect(-7, 0, 14, 68);
    g.fillStyle = css(C.deep);
    g.fillRect(-32, -18, 64, 36);
    g.fillStyle = css(C.coral);
    g.fillRect(-26, -18, 52, 36);
    g.fillStyle = css(C.yellow);
    g.fillRect(-6, -18, 12, 36);
  });
}
