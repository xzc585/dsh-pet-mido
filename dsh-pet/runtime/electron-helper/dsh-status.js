/**
 * 独立模式下尚未连接 DeepSeek Harness 时，在米豆旁显示一句安静、可持续看见的状态提示。
 * 不是弹窗。连上之后窗口会重建，本提示不再出现。
 * @module dsh-pet/runtime/electron-helper/dsh-status
 */
/** Quiet standalone-mode hint when DeepSeek Harness is not connected. */
'use strict';

const STANDALONE_STATUS_TEXT = '尚未连接 DeepSeek Harness';
const STANDALONE_STATUS_GAP = 5;

function startStandaloneStatusHint() {
  if (!APP_MODE_UI || DSH_CONNECTED) return;
  for (const sprite of sprites) sprite.setStandaloneStatus(true);
}

Object.assign(PetSprite.prototype, {
  setStandaloneStatus(visible) {
    if (!visible) {
      if (this.statusBadge) {
        this.statusBadge.remove();
        this.statusBadge = null;
        this.refreshPopupBounds();
      }
      return;
    }
    if (!this.statusBadge) {
      this.statusBadge = document.createElement('span');
      this.statusBadge.className = 'pet-memory-usage pet-dsh-status';
      this.statusBadge.textContent = STANDALONE_STATUS_TEXT;
      this.el.appendChild(this.statusBadge);
      this.statusBadgeSize = { width: this.statusBadge.offsetWidth, height: this.statusBadge.offsetHeight };
      this.refreshPopupBounds();
      return;
    }
    this.layoutStandaloneStatus();
  },

  layoutStandaloneStatus() {
    const badge = this.statusBadge;
    if (!badge) return;
    const area = this.visibleClampRect();
    const gap = STANDALONE_STATUS_GAP;
    const { width, height } = this.statusBadgeSize || {};
    if (!area || !width || area.w < width + gap * 2) {
      badge.classList.toggle('is-placed', false);
      return;
    }
    const center = this.winOffset.x + this.halfW;
    const left = Math.max(area.x + gap, Math.min(center - width / 2, area.x + area.w - width - gap));
    // Keep this quieter badge under the pet, or above if the lower edge has no room.
    const below = this.winOffset.y + this.winH + gap;
    const above = this.winOffset.y + this.bottomPad - height - gap;
    const top = below + height <= area.y + area.h - gap ? below : above;
    if (top < area.y + gap || top + height > area.y + area.h - gap) {
      badge.classList.toggle('is-placed', false);
      return;
    }
    const x = left - this.winOffset.x + 'px';
    const y = top - this.winOffset.y + 'px';
    if (badge.style.left !== x) badge.style.left = x;
    if (badge.style.top !== y) badge.style.top = y;
    badge.classList.toggle('is-placed', true);
  },
});
