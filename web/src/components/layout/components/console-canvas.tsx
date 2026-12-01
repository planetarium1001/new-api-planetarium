/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/**
 * Static console backdrop for the `solid` background preference (PRD ac-6).
 *
 * 约束（星枢 0.0.3 / U03，改动前先读）：
 * - 这是一个纯 CSS 装饰层：**不得**引入 `<canvas>`、`requestAnimationFrame`、
 *   指针监听或任何动画。用户要的是「纯色」，控制台空闲时应当 0 运行时成本。
 * - 只负责铺 `--background` 与 ≤3 % 的主题 wash；wash 的数值全部收敛在
 *   `styles/ambient.css` 的 `--pl-canvas-wash-*` / `--pl-canvas-grain-opacity`
 *   三个 token 里，10 个 flavor 自动跟随，改强度只改数字。
 * - `fixed inset-0 z-0` 与 `.pl-sky` 保持同一层叠约定：内容列（`z-10`）永远在
 *   它之上；`aria-hidden` + `pointer-events: none` 保证它不可读、不吞事件。
 */
export function ConsoleCanvas() {
  return <div className='pl-canvas' aria-hidden='true' data-console-canvas='' />
}
