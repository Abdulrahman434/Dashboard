/**
 * Pictures that ship with the dashboard. Their address differs per build ("/src/…" on a developer copy,
 * "/assets/name-hash.webp" on the live site, with a new hash after each release), so an address saved by
 * one build is dead in another. This turns any of them into the address of the build running now.
 */
import corridor from '../assets/login-corridor.jpg';
import room from './img/patient-room.png';
import lunch from './img/lunch.webp';
import mealOrder from './img/meal-order.webp';

const FILES: [name: string, ext: string, src: string][] = [
  ['login-corridor', 'jpg', corridor], ['patient-room', 'png', room], ['lunch', 'webp', lunch], ['meal-order', 'webp', mealOrder],
];

/** The built-in picture a saved address points to: its stable file name and where it is now. Null for anything else. */
export function builtIn(saved: string): { file: string; src: string } | null {
  const path = saved.replace(/^https?:\/\/(localhost|127\.0\.0\.1|dashboard\.careinn\.com)(:\d+)?(?=\/)/, '').split('?')[0];
  if (!/^\/(src|assets)\//.test(path)) return null;
  const file = path.split('/').pop()!;
  const hit = FILES.find(([name, ext]) => file === `${name}.${ext}` || (file.startsWith(`${name}-`) && file.endsWith(`.${ext}`) && file.length === name.length + ext.length + 10));
  return hit ? { file: `${hit[0]}.${hit[1]}`, src: hit[2] } : null;
}
