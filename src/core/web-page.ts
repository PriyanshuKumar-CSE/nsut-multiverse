import type Phaser from 'phaser';
import './web-page.css';

/** Covers the game with a web page until the scene ends. Phones only open their keyboard and menus for one. */
export function openWebPage(scene: Phaser.Scene, html: string): HTMLElement {
  const page = document.createElement('div');
  page.className = 'web-page';
  page.tabIndex = -1; // so its keys still work after a click on plain text
  page.innerHTML = `<main>${html}</main>`;
  document.body.append(page);

  // Otherwise the Hub's keys, such as W, A, S and D, could not be typed.
  scene.input.keyboard?.disableGlobalCapture();
  scene.events.once('shutdown', () => {
    scene.input.keyboard?.enableGlobalCapture();
    page.remove();
    window.scrollTo(0, 0); // a phone's keyboard can leave the page scrolled
  });
  return page;
}

export function find<T extends Element>(page: Element, selector: string, type: new () => T): T {
  const found = page.querySelector(selector);
  if (!(found instanceof type)) throw new Error(`The page has no ${selector}`);
  return found;
}
