/**
 * X Viral Monitor Clone — Enhanced Lightbox & Long-Image Reader (`lib/image-viewer.js`)
 * Enhances X's native image modal with:
 * - Ctrl/Wheel or Trackpad pinch zoom (1x to 5x)
 * - Click & drag panning
 * - Double-click reset
 * - Automatic Long-Image Reading Mode when image aspect ratio (height / width) > 3
 */
(function () {
  "use strict";

  class EnhancedImageViewer {
    constructor() {
      this.enabled = true;
      this.scale = 1;
      this.translateX = 0;
      this.translateY = 0;
      this.isDragging = false;
      this.startX = 0;
      this.startY = 0;
      this.longModeActive = false;
      this.init();
    }

    setEnabled(flag) {
      this.enabled = Boolean(flag);
    }

    init() {
      // Wheel zoom on lightbox images
      window.addEventListener(
        "wheel",
        (e) => {
          if (!this.enabled) return;
          const modalImg = this.getActiveModalImage(e.target);
          if (!modalImg) return;

          if (this.longModeActive && !e.ctrlKey && !e.metaKey) {
            // Allow natural vertical scroll in long-image mode
            return;
          }

          e.preventDefault();
          const delta = e.deltaY < 0 ? 0.18 : -0.18;
          this.scale = Math.min(5, Math.max(0.8, this.scale + delta));
          this.applyTransform(modalImg);
        },
        { passive: false }
      );

      // Double click to toggle 2x zoom or reset
      window.addEventListener("dblclick", (e) => {
        if (!this.enabled) return;
        const modalImg = this.getActiveModalImage(e.target);
        if (!modalImg) return;

        e.preventDefault();
        if (this.scale > 1.05) {
          this.resetTransform(modalImg);
        } else {
          this.scale = 2.2;
          this.applyTransform(modalImg);
        }
      });

      // Drag to pan when zoomed in
      window.addEventListener("mousedown", (e) => {
        if (!this.enabled || e.button !== 0) return;
        const modalImg = this.getActiveModalImage(e.target);
        if (!modalImg || this.scale <= 1.05) return;

        e.preventDefault();
        this.isDragging = true;
        this.activeImg = modalImg;
        this.startX = e.clientX - this.translateX;
        this.startY = e.clientY - this.translateY;
      });

      window.addEventListener("mousemove", (e) => {
        if (!this.isDragging || !this.activeImg) return;
        this.translateX = e.clientX - this.startX;
        this.translateY = e.clientY - this.startY;
        this.applyTransform(this.activeImg);
      });

      window.addEventListener("mouseup", () => {
        this.isDragging = false;
        this.activeImg = null;
      });
    }

    getActiveModalImage(target) {
      if (!target || !(target instanceof Element)) return null;
      const dialog = target.closest('[aria-modal="true"], [role="dialog"]');
      if (!dialog) return null;
      const img = dialog.querySelector('[data-testid="swipe-to-dismiss"] img, img[src*="pbs.twimg.com/media"]');
      return img || null;
    }

    inspectModalImage(img) {
      if (!this.enabled || !img || img.dataset.xvmEnhanced === "1") return;
      img.dataset.xvmEnhanced = "1";
      this.resetTransform(img);

      const checkAspectRatio = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (w > 0 && h / w > 3.0) {
          this.enableLongImageReader(img);
        }
      };

      if (img.complete && img.naturalWidth > 0) {
        checkAspectRatio();
      } else {
        img.addEventListener("load", checkAspectRatio, { once: true });
      }
    }

    enableLongImageReader(img) {
      const dialog = img.closest('[aria-modal="true"], [role="dialog"]');
      if (!dialog || dialog.querySelector(".xvm-long-image-bar")) return;

      this.longModeActive = true;
      const bar = document.createElement("div");
      bar.className = "xvm-long-image-bar";
      bar.innerHTML = `
        <span>📜 已检测超长图 (高宽比 ${(img.naturalHeight / img.naturalWidth).toFixed(1)}:1)</span>
        <button type="button" class="xvm-long-toggle-btn">切换等宽长图阅读模式</button>
      `;

      let isReaderMode = false;
      const btn = bar.querySelector(".xvm-long-toggle-btn");
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        isReaderMode = !isReaderMode;
        if (isReaderMode) {
          this.openLongImageOverlay(img.src);
        }
      });

      dialog.appendChild(bar);
    }

    openLongImageOverlay(src) {
      const existing = document.querySelector(".xvm-long-reader-overlay");
      if (existing) existing.remove();

      const overlay = document.createElement("div");
      overlay.className = "xvm-long-reader-overlay";
      overlay.innerHTML = `
        <div class="xvm-long-reader-toolbar">
          <span>📜 XVM 长图阅读器 (滚轮上下阅读 · 点击空白处关闭)</span>
          <button type="button" class="xvm-long-reader-close">关闭 ✕</button>
        </div>
        <div class="xvm-long-reader-scroll">
          <img src="${src}" alt="Long Image Reader" class="xvm-long-reader-img" />
        </div>
      `;

      overlay.addEventListener("click", (e) => {
        if (e.target === overlay || e.target.classList.contains("xvm-long-reader-close") || e.target.classList.contains("xvm-long-reader-scroll")) {
          overlay.remove();
        }
      });

      document.body.appendChild(overlay);
    }

    resetTransform(img) {
      this.scale = 1;
      this.translateX = 0;
      this.translateY = 0;
      this.longModeActive = false;
      if (img) {
        img.style.transform = "";
        img.style.cursor = "zoom-in";
      }
    }

    applyTransform(img) {
      if (!img) return;
      img.style.transition = this.isDragging ? "none" : "transform 0.1s ease-out";
      img.style.transform = `translate(${this.translateX}px, ${this.translateY}px) scale(${this.scale})`;
      img.style.cursor = this.scale > 1.05 ? "grab" : "zoom-in";
    }
  }

  window.XVMImageViewer = new EnhancedImageViewer();
})();
