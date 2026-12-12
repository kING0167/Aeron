import { CurrencyPipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Product, ProductVariant } from 'shared';

interface MoodPalette {
  bg: string;
  glow: string;
  accent: string;
}

interface HeroSlide {
  key: string;
  product: Product;
  variant: ProductVariant;
  ghostTitle: string;
  mood: MoodPalette;
}

@Component({
  selector: 'app-product-stage-hero',
  imports: [CurrencyPipe, RouterLink, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section
      class="stage-hero animate-enter"
      [style.--stage-bg]="activeMood().bg"
      [style.--stage-glow]="activeMood().glow"
      [style.--stage-accent]="activeMood().accent"
      (pointerdown)="onSwipeStart($event)"
      (pointerup)="onSwipeEnd($event)"
      (keydown.arrowleft)="prev()"
      (keydown.arrowright)="next()"
      tabindex="0"
      aria-label="AERON product showcase carousel"
    >
      <!-- Moody radial spotlight + subtle film grain -->
      <div class="stage-spotlight" aria-hidden="true"></div>
      <div class="stage-grain" aria-hidden="true"></div>

      <!-- Subtle floating depth bokeh accents (react to slide mood) -->
      <div class="depth-orb orb-1" aria-hidden="true"></div>
      <div class="depth-orb orb-2" aria-hidden="true"></div>
      <div class="depth-orb orb-3" aria-hidden="true"></div>

      <!-- Visual Stage: Giant Ghost Typography BEHIND Depth-Layered Transparent Products -->
      <div class="visual-stage">
        <!-- Giant monumental background title -->
        <div class="ghost-title-wrap" aria-hidden="true">
          <span class="ghost-title">{{ activeSlide()?.ghostTitle || 'AERON' }}</span>
        </div>

        <!-- Depth-Layered Product Slides (Left / Center / Right) -->
        @if (slides().length > 0) {
          <div class="carousel-track">
            @for (slide of slides(); track slide.key; let i = $index) {
              @let role = slideRole(i);
              <div
                class="slide-slot"
                [class.role-center]="role === 'center'"
                [class.role-left]="role === 'left'"
                [class.role-right]="role === 'right'"
                [class.role-hidden]="role === 'hidden'"
                (click)="onSlotClick(role, i)"
              >
                <div class="product-float">
                  @if (slide.product.image_url) {
                    <img
                      [src]="slide.product.image_url"
                      [alt]="slide.product.name + ' — ' + slide.variant.flavor"
                      class="cutout-img"
                      draggable="false"
                    />
                  } @else {
                    <!-- Sleek transparent hardware silhouette fallback until a PNG photo is uploaded -->
                    <svg
                      class="cutout-svg"
                      viewBox="0 0 220 420"
                      fill="none"
                      xmlns="http://www.w3.org/2000/svg"
                      role="img"
                      [attr.aria-label]="slide.product.name"
                    >
                      <defs>
                        <linearGradient [attr.id]="'bodyGrad-' + i" x1="40" y1="90" x2="185" y2="395" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stop-color="#2c2d36" />
                          <stop offset="45%" stop-color="#14151a" />
                          <stop offset="100%" stop-color="#0b0b0e" />
                        </linearGradient>
                        <linearGradient [attr.id]="'edgeGrad-' + i" x1="55" y1="120" x2="165" y2="120" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.28" />
                          <stop offset="50%" stop-color="#ffffff" stop-opacity="0.04" />
                          <stop offset="100%" stop-color="#ffffff" stop-opacity="0.2" />
                        </linearGradient>
                        <linearGradient [attr.id]="'liqGrad-' + i" x1="72" y1="68" x2="148" y2="148" gradientUnits="userSpaceOnUse">
                          <stop offset="0%" [attr.stop-color]="slide.mood.accent" stop-opacity="0.95" />
                          <stop offset="100%" [attr.stop-color]="slide.mood.accent" stop-opacity="0.35" />
                        </linearGradient>
                      </defs>
                      <!-- Mouthpiece -->
                      <rect x="78" y="18" width="64" height="58" rx="18" fill="#17171c" stroke="rgba(255,255,255,0.14)" stroke-width="1.5" />
                      <!-- Smoked translucent cartridge -->
                      <rect x="64" y="64" width="92" height="82" rx="14" fill="rgba(26,28,36,0.72)" stroke="rgba(255,255,255,0.18)" stroke-width="1.5" />
                      <!-- Glowing e-liquid core -->
                      <rect x="74" y="80" width="72" height="58" rx="9" [attr.fill]="'url(#liqGrad-' + i + ')'" />
                      <!-- Center steel chimney -->
                      <rect x="104" y="64" width="12" height="78" rx="4" fill="#d4d4dc" fill-opacity="0.5" />
                      <!-- Brushed metallic accent collar -->
                      <rect x="54" y="140" width="112" height="16" rx="5" [attr.fill]="slide.mood.accent" />
                      <!-- Anodized unibody chassis -->
                      <rect x="56" y="154" width="108" height="244" rx="30" [attr.fill]="'url(#bodyGrad-' + i + ')'" [attr.stroke]="'url(#edgeGrad-' + i + ')'" stroke-width="2" />
                      <!-- Subtle specular highlight ribbon -->
                      <rect x="68" y="170" width="14" height="210" rx="7" fill="#ffffff" fill-opacity="0.06" />
                      <!-- Recessed LED indicator strip -->
                      <rect x="103" y="218" width="14" height="62" rx="7" fill="#08080a" />
                      <rect x="107" y="226" width="6" height="46" rx="3" [attr.fill]="slide.mood.accent" />
                      <!-- Subtle AERON engraving -->
                      <text x="110" y="346" text-anchor="middle" fill="rgba(255,255,255,0.34)" font-family="Space Grotesk, sans-serif" font-size="11" font-weight="700" letter-spacing="4">AERON</text>
                    </svg>
                  }
                </div>
              </div>
            }
          </div>
        } @else {
          <div class="empty-stage">
            <span class="mono">LIVE CATALOG SYNCING</span>
          </div>
        }

        <!-- Frosted Circular Navigation Arrows -->
        @if (slides().length > 1) {
          <button
            type="button"
            class="nav-arrow prev"
            aria-label="Previous product"
            (click)="prev()"
          >
            <i class="pi pi-chevron-left" aria-hidden="true"></i>
          </button>
          <button
            type="button"
            class="nav-arrow next"
            aria-label="Next product"
            (click)="next()"
          >
            <i class="pi pi-chevron-right" aria-hidden="true"></i>
          </button>
        }
      </div>

      <!-- Bottom Editorial Bar (Product Details Left · Price & Action Right) -->
      @if (activeSlide(); as cur) {
        <div class="stage-footer">
          <div class="footer-left">
            <div class="meta-row">
              <span class="accent-dot" aria-hidden="true"></span>
              @if (cur.product.brand) {
                <span class="mono">{{ cur.product.brand }}</span>
                <span class="sep">·</span>
              }
              <span>{{ cur.product.category?.name || 'AERON' }}</span>
              <span class="sep">·</span>
              <span class="stock-chip mono">{{ cur.variant.inventory?.available ?? 0 }} in stock</span>
            </div>

            <h1>{{ cur.product.name }}</h1>

            <p class="hero-copy">
              {{
                cur.product.description ||
                  'Synced live with our Baguio City counter. Order via COD, GCash, or Maya with real-time rider tracking.'
              }}
            </p>

            <!-- Flavor selector when viewing product-level slides -->
            @if ((cur.product.variants?.length ?? 0) > 1 && products.length > 1) {
              <div class="flavor-row">
                @for (v of cur.product.variants || []; track v.id) {
                  <button
                    type="button"
                    class="hero-flavor-pill"
                    [class.active]="cur.variant.id === v.id"
                    (click)="selectVariant.emit({ productId: cur.product.id, variantId: v.id })"
                  >
                    {{ v.flavor }}
                  </button>
                }
              </div>
            } @else {
              <div class="active-flavor-tag mono">
                Flavor: <strong>{{ cur.variant.flavor }}</strong>
              </div>
            }
          </div>

          <div class="footer-right">
            <div class="price-stack">
              <span class="price-lbl">Live Price</span>
              <strong class="price-num mono">{{ cur.variant.price | currency: 'PHP':'symbol':'1.2-2' }}</strong>
            </div>

            <div class="cta-stack">
              <p-button
                label="Add to Bag"
                icon="pi pi-shopping-bag"
                styleClass="hero-add-btn"
                (onClick)="addToBag.emit({ product: cur.product, variant: cur.variant })"
              />
              <a routerLink="/track" class="discover-link">
                <span>Track Order</span>
                <i class="pi pi-arrow-right" aria-hidden="true"></i>
              </a>
            </div>
          </div>
        </div>
      }

      <!-- Slide Counter / Dots -->
      @if (slides().length > 1) {
        <div class="slide-dots" role="tablist" aria-label="Choose showcase item">
          @for (s of slides(); track s.key; let i = $index) {
            <button
              type="button"
              class="dot-btn"
              [class.active]="activeIndex() === i"
              [attr.aria-label]="'Show ' + s.product.name + ' ' + s.variant.flavor"
              [attr.aria-selected]="activeIndex() === i"
              (click)="goTo(i)"
            ></button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .stage-hero {
      position: relative;
      border-radius: var(--radius-lg);
      background: var(--stage-bg, #0d0c0a);
      border: 1px solid var(--color-border);
      overflow: hidden;
      margin-bottom: 2rem;
      transition: background-color 650ms var(--ease-out);
      outline: none;
    }

    .stage-spotlight {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background: radial-gradient(circle at 50% 42%, var(--stage-glow, rgba(212, 175, 55, 0.22)) 0%, transparent 62%);
      transition: background 650ms var(--ease-out);
    }

    .stage-grain {
      position: absolute;
      inset: 0;
      pointer-events: none;
      opacity: 0.045;
      background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 240 240' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    }

    /* Subtle floating depth bokeh orbs */
    .depth-orb {
      position: absolute;
      border-radius: 999px;
      pointer-events: none;
      background: radial-gradient(circle at 30% 30%, var(--stage-accent, #d4af37), transparent 72%);
      opacity: 0.16;
      transition: background 650ms var(--ease-out), transform 650ms var(--ease-out);
    }
    .orb-1 { width: 140px; height: 140px; top: 10%; left: 10%; filter: blur(18px); }
    .orb-2 { width: 110px; height: 110px; top: 18%; right: 12%; filter: blur(14px); }
    .orb-3 { width: 90px; height: 90px; bottom: 26%; right: 24%; filter: blur(20px); }

    /* Visual Carousel Stage */
    .visual-stage {
      position: relative;
      height: clamp(340px, 50vh, 470px);
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
      touch-action: pan-y;
    }

    .ghost-title-wrap {
      position: absolute;
      inset: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      padding: 0 1.5rem;
      overflow: hidden;
    }

    .ghost-title {
      font-family: var(--font-heading);
      font-size: clamp(3.6rem, 13.5vw, 11.2rem);
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      line-height: 0.92;
      color: rgba(255, 255, 255, 0.15);
      white-space: nowrap;
      text-align: center;
      user-select: none;
      transition: opacity 420ms var(--ease-out), transform 520ms var(--ease-out);
    }

    .carousel-track {
      position: relative;
      width: 100%;
      height: 100%;
    }

    .slide-slot {
      position: absolute;
      top: 50%;
      left: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      will-change: transform, opacity, left;
      transition:
        left 650ms var(--ease-out),
        transform 650ms var(--ease-out),
        opacity 650ms var(--ease-out),
        filter 650ms var(--ease-out);
    }

    .slide-slot.role-center {
      z-index: 30;
      left: 50%;
      transform: translate(-50%, -50%) scale(1);
      opacity: 1;
      filter: blur(0px);
      cursor: default;
    }

    .slide-slot.role-left {
      z-index: 20;
      left: 17%;
      transform: translate(-50%, -46%) scale(0.55) rotate(-5deg);
      opacity: 0.56;
      filter: blur(2.5px);
      cursor: pointer;
    }

    .slide-slot.role-right {
      z-index: 20;
      left: 83%;
      transform: translate(-50%, -46%) scale(0.55) rotate(5deg);
      opacity: 0.56;
      filter: blur(2.5px);
      cursor: pointer;
    }

    .slide-slot.role-hidden {
      z-index: 5;
      left: 50%;
      transform: translate(-50%, -50%) scale(0.32);
      opacity: 0;
      pointer-events: none;
    }

    @keyframes gentleLevitate {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-9px); }
    }

    .role-center .product-float {
      animation: gentleLevitate 4.4s ease-in-out infinite;
    }

    .cutout-img {
      max-height: clamp(250px, 42vh, 390px);
      max-width: min(360px, 68vw);
      width: auto;
      height: auto;
      object-fit: contain;
      display: block;
      user-select: none;
      filter: drop-shadow(0 28px 42px rgba(0, 0, 0, 0.72));
    }

    .cutout-svg {
      height: clamp(250px, 41vh, 365px);
      width: auto;
      display: block;
      filter: drop-shadow(0 28px 40px rgba(0, 0, 0, 0.72));
    }

    .empty-stage {
      z-index: 20;
      color: var(--color-muted-foreground);
      font-size: 0.78rem;
      letter-spacing: 0.14em;
    }

    /* Circular Frosted Navigation Arrows */
    .nav-arrow {
      position: absolute;
      top: 50%;
      transform: translateY(-50%);
      z-index: 40;
      width: 46px;
      height: 46px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(12, 12, 16, 0.52);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      color: #ffffff;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 0.95rem;
      transition: background-color 160ms ease, border-color 160ms ease, transform 120ms var(--ease-out);

      &.prev { left: 1.25rem; }
      &.next { right: 1.25rem; }
      &:active { transform: translateY(-50%) scale(0.94); }
    }

    @media (hover: hover) and (pointer: fine) {
      .nav-arrow:hover {
        background: rgba(255, 255, 255, 0.14);
        border-color: var(--stage-accent, var(--color-accent));
      }
      .slide-slot.role-left:hover,
      .slide-slot.role-right:hover {
        opacity: 0.8;
        filter: blur(1px);
      }
      .hero-flavor-pill:hover:not(.active) {
        border-color: rgba(255, 255, 255, 0.36);
        color: #ffffff;
      }
      .discover-link:hover {
        color: var(--stage-accent, var(--color-accent));
      }
    }

    /* Bottom Editorial Bar */
    .stage-footer {
      position: relative;
      z-index: 35;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 1.5rem;
      padding: 0 2rem 1.75rem;
      background: linear-gradient(180deg, transparent 0%, rgba(8, 8, 10, 0.55) 45%, rgba(8, 8, 10, 0.88) 100%);
    }

    .footer-left {
      display: flex;
      flex-direction: column;
      gap: 0.45rem;
      max-width: 540px;
      min-width: 0;
    }

    .meta-row {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
      font-size: 0.74rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--color-secondary);
    }

    .accent-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: var(--stage-accent, var(--color-accent));
    }

    .sep { opacity: 0.35; }

    .stock-chip {
      color: #34d399;
      text-transform: none;
      letter-spacing: 0;
    }

    h1 {
      margin: 0;
      font-size: clamp(1.65rem, 3vw, 2.35rem);
      font-weight: 700;
      line-height: 1.08;
      color: #ffffff;
    }

    .hero-copy {
      margin: 0;
      font-size: 0.86rem;
      line-height: 1.55;
      color: var(--color-muted-foreground);
    }

    .flavor-row {
      display: flex;
      flex-wrap: wrap;
      gap: 0.4rem;
      margin-top: 0.2rem;
    }

    .hero-flavor-pill {
      min-height: 34px;
      padding: 0.25rem 0.7rem;
      border-radius: 999px;
      border: 1px solid var(--color-border-strong);
      background: rgba(255, 255, 255, 0.04);
      color: var(--color-secondary);
      font-size: 0.78rem;
      font-weight: 500;

      &.active {
        background: rgba(212, 175, 55, 0.16);
        border-color: var(--stage-accent, var(--color-accent));
        color: #ffffff;
        font-weight: 600;
      }
    }

    .active-flavor-tag {
      font-size: 0.78rem;
      color: var(--color-muted-foreground);
      strong { color: #ffffff; }
    }

    .footer-right {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 0.75rem;
      flex-shrink: 0;
    }

    .price-stack {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      .price-lbl {
        font-size: 0.68rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--color-muted-foreground);
      }
      .price-num {
        font-size: 1.65rem;
        font-weight: 700;
        color: #ffffff;
        line-height: 1.1;
      }
    }

    .cta-stack {
      display: flex;
      align-items: center;
      gap: 0.85rem;
      flex-wrap: wrap;
    }

    ::ng-deep .hero-add-btn {
      background: var(--color-accent) !important;
      border-color: var(--color-accent) !important;
      color: #08080a !important;
      font-weight: 700 !important;
      min-height: 44px !important;
      padding-inline: 1.25rem !important;
      border-radius: 999px !important;
    }

    .discover-link {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      min-height: 44px;
      font-size: 0.84rem;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: #ffffff;
      text-decoration: none;
      transition: color 160ms ease;
    }

    /* Bottom Progress Dots */
    .slide-dots {
      position: relative;
      z-index: 35;
      display: flex;
      justify-content: center;
      align-items: center;
      gap: 0.45rem;
      padding: 0 1rem 1.1rem;
      background: rgba(8, 8, 10, 0.88);
    }

    .dot-btn {
      width: 24px;
      height: 4px;
      border-radius: 999px;
      border: none;
      padding: 0;
      background: rgba(255, 255, 255, 0.2);
      transition: background-color 220ms ease, width 220ms var(--ease-out);

      &.active {
        width: 40px;
        background: var(--stage-accent, var(--color-accent));
      }
    }

    @media (max-width: 768px) {
      .visual-stage {
        height: 300px;
      }
      .slide-slot.role-left {
        left: 9%;
        transform: translate(-50%, -46%) scale(0.42) rotate(-5deg);
        opacity: 0.42;
      }
      .slide-slot.role-right {
        left: 91%;
        transform: translate(-50%, -46%) scale(0.42) rotate(5deg);
        opacity: 0.42;
      }
      .nav-arrow {
        width: 42px;
        height: 42px;
        &.prev { left: 0.65rem; }
        &.next { right: 0.65rem; }
      }
      .stage-footer {
        flex-direction: column;
        align-items: stretch;
        padding: 0.25rem 1.15rem 1.25rem;
        gap: 1rem;
      }
      .footer-right {
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
        flex-wrap: wrap;
        padding-top: 0.75rem;
        border-top: 1px solid var(--color-border);
      }
      .price-stack {
        align-items: flex-start;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .role-center .product-float {
        animation: none;
      }
    }
  `,
})
export class ProductStageHeroComponent implements OnChanges {
  @Input() products: Product[] = [];
  @Input() selectedVariantMap: Record<number, number> = {};

  @Output() selectVariant = new EventEmitter<{ productId: number; variantId: number }>();
  @Output() addToBag = new EventEmitter<{ product: Product; variant: ProductVariant }>();

  readonly productsSignal = signal<Product[]>([]);
  readonly variantMapSignal = signal<Record<number, number>>({});
  readonly activeIndex = signal(0);

  private swipeStartX: number | null = null;
  private swipeStartY: number | null = null;

  readonly slides = computed<HeroSlide[]>(() => {
    const prods = this.productsSignal();
    const vMap = this.variantMapSignal();
    if (prods.length === 0) return [];

    // When 2+ products exist: cycle through all products (with their selected flavor).
    // When 1 product exists: cycle through each in-stock flavor of that product.
    if (prods.length >= 2) {
      return prods
        .filter((p) => (p.variants?.length ?? 0) > 0)
        .map((p) => {
          const chosenId = vMap[p.id];
          const v = p.variants!.find((item) => item.id === chosenId) ?? p.variants![0];
          return {
            key: `prod-${p.id}`,
            product: p,
            variant: v,
            ghostTitle: this.makeGhostWord(p.name),
            mood: this.resolveMood(`${p.name} ${v.flavor}`),
          };
        });
    }

    const solo = prods[0];
    return (solo.variants || []).map((v) => ({
      key: `var-${v.id}`,
      product: solo,
      variant: v,
      ghostTitle: this.makeGhostWord(v.flavor || solo.name),
      mood: this.resolveMood(`${solo.name} ${v.flavor}`),
    }));
  });

  readonly activeSlide = computed<HeroSlide | null>(() => {
    const list = this.slides();
    if (list.length === 0) return null;
    const idx = ((this.activeIndex() % list.length) + list.length) % list.length;
    return list[idx];
  });

  readonly activeMood = computed<MoodPalette>(() => {
    return (
      this.activeSlide()?.mood ?? {
        bg: '#0d0c0a',
        glow: 'rgba(212, 175, 55, 0.22)',
        accent: '#d4af37',
      }
    );
  });

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['products']) {
      this.productsSignal.set(this.products || []);
      const maxLen = this.slides().length;
      if (maxLen > 0 && this.activeIndex() >= maxLen) {
        this.activeIndex.set(0);
      }
    }
    if (changes['selectedVariantMap']) {
      this.variantMapSignal.set({ ...(this.selectedVariantMap || {}) });
    }
  }

  prev(): void {
    const len = this.slides().length;
    if (len <= 1) return;
    this.activeIndex.update((i) => (i - 1 + len) % len);
  }

  next(): void {
    const len = this.slides().length;
    if (len <= 1) return;
    this.activeIndex.update((i) => (i + 1) % len);
  }

  goTo(index: number): void {
    this.activeIndex.set(index);
  }

  slideRole(index: number): 'center' | 'left' | 'right' | 'hidden' {
    const len = this.slides().length;
    if (len === 0) return 'hidden';
    const cur = ((this.activeIndex() % len) + len) % len;
    if (index === cur) return 'center';
    if (len === 2) {
      return index === (cur + 1) % len ? 'right' : 'hidden';
    }
    if (index === (cur - 1 + len) % len) return 'left';
    if (index === (cur + 1) % len) return 'right';
    return 'hidden';
  }

  onSlotClick(role: 'center' | 'left' | 'right' | 'hidden', index: number): void {
    if (role === 'left' || role === 'right') {
      this.goTo(index);
    }
  }

  onSwipeStart(e: PointerEvent): void {
    this.swipeStartX = e.clientX;
    this.swipeStartY = e.clientY;
  }

  onSwipeEnd(e: PointerEvent): void {
    if (this.swipeStartX === null || this.swipeStartY === null) return;
    const dx = e.clientX - this.swipeStartX;
    const dy = e.clientY - this.swipeStartY;
    this.swipeStartX = null;
    this.swipeStartY = null;

    // Trigger slide change only on clear horizontal swipe
    if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      if (dx < 0) this.next();
      else this.prev();
    }
  }

  private makeGhostWord(text: string): string {
    const clean = text.trim();
    if (!clean) return 'AERON';
    // Keep monumental headline punchy (up to 12 chars or first 2 short words)
    if (clean.length <= 12) return clean.toUpperCase();
    return clean.split(/\s+/).slice(0, 2).join(' ').toUpperCase();
  }

  private resolveMood(label: string): MoodPalette {
    const s = label.toLowerCase();
    if (s.includes('menthol') || s.includes('mint') || s.includes('ice') || s.includes('cool') || s.includes('frost')) {
      return { bg: '#07131a', glow: 'rgba(56, 189, 248, 0.24)', accent: '#38bdf8' };
    }
    if (s.includes('straw') || s.includes('berry') || s.includes('cherry') || s.includes('watermelon') || s.includes('dragon')) {
      return { bg: '#18080e', glow: 'rgba(251, 113, 133, 0.24)', accent: '#fb7185' };
    }
    if (s.includes('bubble') || s.includes('cotton') || s.includes('lychee') || s.includes('guava')) {
      return { bg: '#150a1b', glow: 'rgba(232, 121, 249, 0.22)', accent: '#e879f9' };
    }
    if (s.includes('grape') || s.includes('taro') || s.includes('plum') || s.includes('blueberry')) {
      return { bg: '#100a1d', glow: 'rgba(167, 139, 250, 0.24)', accent: '#a78bfa' };
    }
    if (s.includes('mango') || s.includes('peach') || s.includes('passion') || s.includes('orange') || s.includes('lemon')) {
      return { bg: '#191106', glow: 'rgba(245, 158, 11, 0.24)', accent: '#f59e0b' };
    }
    if (s.includes('apple') || s.includes('melon') || s.includes('kiwi') || s.includes('lime') || s.includes('matcha')) {
      return { bg: '#071610', glow: 'rgba(52, 211, 153, 0.22)', accent: '#34d399' };
    }
    return { bg: '#0e0d0a', glow: 'rgba(212, 175, 55, 0.22)', accent: '#d4af37' };
  }
}
