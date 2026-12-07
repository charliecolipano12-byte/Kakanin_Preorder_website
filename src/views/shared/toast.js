/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { state } from '../../lib/state.js';
import { getIconSvg } from '../../lib/icons.js';

export function renderToast() {
  if (!state.toast.message) return '';

  const action = state.toast.action;
  return `
    <div
      id="toast-root"
      class="toast-root fixed z-50"
      role="status"
      aria-live="polite"
    >
      <div class="flex w-full items-center gap-3 px-4 py-3 bg-[#332b25] text-white text-sm rounded-[10px] shadow-xl border border-[#e7ddd1]/20 animate-in fade-in slide-in-from-bottom-2 duration-200">
        <span class="text-[#d8994a] shrink-0">${getIconSvg('sparkles', 'w-4 h-4')}</span>
        <span class="toast-message font-medium flex-1 min-w-0 break-words">${state.toast.message}</span>
        ${action ? `
          <button type="button" id="toast-action-btn" class="shrink-0 whitespace-nowrap px-2.5 py-1 text-xs font-bold text-[#754426] bg-[#fffdf9] hover:bg-[#d8994a] hover:text-white rounded-[8px] transition-colors cursor-pointer">
            ${escapeHtml(action.label)}
          </button>
        ` : ''}
      </div>
    </div>
  `;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
}
