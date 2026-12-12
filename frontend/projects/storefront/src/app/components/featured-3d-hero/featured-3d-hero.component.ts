import { CurrencyPipe } from '@angular/common';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  EventEmitter,
  inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  Output,
  signal,
  SimpleChanges,
  ViewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { Product, ProductVariant } from 'shared';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

interface FinishPreset {
  id: 'obsidian' | 'titanium' | 'champagne';
  label: string;
  swatch: string;
  bodyColor: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  collarColor: number;
}

const FINISH_PRESETS: FinishPreset[] = [
  {
    id: 'obsidian',
    label: 'Obsidian',
    swatch: '#18181d',
    bodyColor: 0x16161b,
    metalness: 0.86,
    roughness: 0.24,
    clearcoat: 0.72,
    collarColor: 0xd4af37,
  },
  {
    id: 'titanium',
    label: 'Titanium',
    swatch: '#7b808a',
    bodyColor: 0x868c97,
    metalness: 0.94,
    roughness: 0.22,
    clearcoat: 0.45,
    collarColor: 0xe2e4e9,
  },
  {
    id: 'champagne',
    label: 'Champagne',
    swatch: '#9c8349',
    bodyColor: 0x9b8248,
    metalness: 0.92,
    roughness: 0.2,
    clearcoat: 0.6,
    collarColor: 0x1c1c22,
  },
];

@Component({
  selector: 'app-featured-3d-hero',
  imports: [CurrencyPipe, RouterLink, ButtonModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="aeron-hero animate-enter" aria-label="Featured product showcase">
      <div class="hero-ambient" aria-hidden="true"></div>

      <div class="hero-grid">
        <!-- Left: Architectural Editorial Copy & Live Featured Product Controls -->
        <div class="hero-info">
          <div class="status-line">
            <span class="live-dot" aria-hidden="true"></span>
            <span>Featured Release</span>
            @if (product?.brand) {
              <span class="dot-sep" aria-hidden="true">·</span>
              <span class="mono">{{ product!.brand }}</span>
            }
            @if (product?.category?.name) {
              <span class="dot-sep" aria-hidden="true">·</span>
              <span>{{ product!.category!.name }}</span>
            }
          </div>

          <h1>{{ product ? product.name : 'AERON Precision Series' }}</h1>

          <p class="hero-desc">
            {{
              product?.description ||
                'Engineered for clean vapor delivery. Synced live with our Baguio City counter — inspect in 360°, pick your flavor, and follow your rider live.'
            }}
          </p>

          @if (product && (product.variants?.length ?? 0) > 0) {
            <div class="hero-flavor-block">
              <div class="hf-head">
                <span>Flavor Edition</span>
                @if (selectedVariant) {
                  <span class="stock-pill mono">
                    {{ selectedVariant.inventory?.available ?? 0 }} in stock
                  </span>
                }
              </div>
              <div class="hf-pills">
                @for (v of product.variants || []; track v.id) {
                  <button
                    type="button"
                    class="hf-pill"
                    [class.active]="selectedVariant?.id === v.id"
                    (click)="variantChange.emit(v.id)"
                  >
                    <span class="flavor-dot" [style.background]="flavorHex(v.flavor)" aria-hidden="true"></span>
                    <span>{{ v.flavor }}</span>
                  </button>
                }
              </div>
            </div>

            @if (selectedVariant) {
              <div class="hero-cta-row">
                <div class="hero-price">
                  <span class="price-caption">Live Counter Price</span>
                  <strong class="mono">{{ selectedVariant.price | currency: 'PHP':'symbol':'1.2-2' }}</strong>
                </div>
                <div class="cta-buttons">
                  <p-button
                    label="Add to Bag"
                    icon="pi pi-shopping-bag"
                    styleClass="aeron-primary-btn"
                    (onClick)="addToBag.emit()"
                  />
                  <a routerLink="/track" class="ghost-btn">
                    <i class="pi pi-compass" aria-hidden="true"></i>
                    <span>Track Order</span>
                  </a>
                </div>
              </div>
            }
          } @else {
            <div class="hero-cta-row">
              <div class="cta-buttons">
                <a href="#catalog-section" class="gold-link-btn">
                  <span>Explore Catalog</span>
                  <i class="pi pi-arrow-down" aria-hidden="true"></i>
                </a>
                <a routerLink="/track" class="ghost-btn">
                  <i class="pi pi-compass" aria-hidden="true"></i>
                  <span>Track Order</span>
                </a>
              </div>
            </div>
          }

          <div class="spec-strip">
            <div class="spec-item">
              <span class="spec-label">Fulfillment</span>
              <span class="spec-val">Live Baguio Rider Map</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Payment</span>
              <span class="spec-val">COD · GCash · Maya</span>
            </div>
            <div class="spec-item">
              <span class="spec-label">Compliance</span>
              <span class="spec-val">Adults 18+ · ID Verified</span>
            </div>
          </div>
        </div>

        <!-- Right: Interactive Three.js 3D Studio Stage -->
        <div class="stage-wrap">
          <div
            #canvasHost
            class="stage-canvas"
            [class.dragging]="isDragging()"
            (pointerdown)="onPointerDown($event)"
            (pointermove)="onPointerMove($event)"
            (pointerup)="onPointerUp($event)"
            (pointercancel)="onPointerUp($event)"
            (pointerleave)="onPointerLeave()"
            role="img"
            [attr.aria-label]="'Interactive 3D view of ' + (product?.name || 'AERON device')"
          >
            @if (webglFailed()) {
              <div class="webgl-fallback">
                <div class="fallback-monolith"></div>
                <span class="mono">AERON STUDIO RENDER</span>
              </div>
            }
            @if (modelLoading()) {
              <div class="model-loading mono">
                <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
                <span>Loading 3D Model...</span>
              </div>
            }
          </div>

          <!-- Stage HUD Controls (Finish switcher or Custom 3D badge + 360° hint) -->
          <div class="stage-hud">
            @if (hasCustomModel()) {
              <span class="custom-3d-badge mono">
                <i class="pi pi-box" aria-hidden="true"></i>
                Custom 3D Model
              </span>
            } @else {
              <div class="finish-swatches" role="group" aria-label="Device finish preview">
                @for (f of finishes; track f.id) {
                  <button
                    type="button"
                    class="finish-btn"
                    [class.active]="activeFinish() === f.id"
                    [attr.aria-label]="f.label + ' finish'"
                    (click)="selectFinish(f)"
                  >
                    <span class="swatch-dot" [style.background]="f.swatch" aria-hidden="true"></span>
                    <span>{{ f.label }}</span>
                  </button>
                }
              </div>
            }
            <span class="drag-hint mono">
              <i class="pi pi-sync" aria-hidden="true"></i>
              Drag 360°
            </span>
          </div>
        </div>
      </div>
    </section>
  `,
  styles: `
    .aeron-hero {
      position: relative;
      border-radius: var(--radius-lg);
      background: #0c0c0f;
      border: 1px solid var(--color-border);
      overflow: hidden;
      margin-bottom: 1.75rem;
    }

    .hero-ambient {
      position: absolute;
      inset: 0;
      pointer-events: none;
      background:
        radial-gradient(circle at 76% 42%, rgba(212, 175, 55, 0.14) 0%, rgba(212, 175, 55, 0.03) 34%, transparent 64%),
        radial-gradient(circle at 18% 85%, rgba(255, 255, 255, 0.035) 0%, transparent 48%);
    }

    .hero-grid {
      position: relative;
      z-index: 1;
      display: grid;
      grid-template-columns: minmax(0, 1.08fr) minmax(0, 0.92fr);
      gap: 1.5rem;
      align-items: center;
      padding: 2.25rem 2.5rem;
    }

    .hero-info {
      display: flex;
      flex-direction: column;
      gap: 1.1rem;
      min-width: 0;
    }

    .status-line {
      display: inline-flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.45rem;
      font-size: 0.76rem;
      font-weight: 600;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--color-secondary);
    }

    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 999px;
      background: var(--color-accent);
      box-shadow: 0 0 0 4px rgba(212, 175, 55, 0.18);
    }

    .dot-sep { opacity: 0.35; }

    h1 {
      margin: 0;
      font-size: clamp(2.1rem, 4.4vw, 3.4rem);
      line-height: 1.02;
      font-weight: 700;
      color: #ffffff;
      letter-spacing: -0.035em;
    }

    .hero-desc {
      margin: 0;
      color: var(--color-muted-foreground);
      font-size: 0.92rem;
      line-height: 1.6;
      max-width: 52ch;
    }

    .hero-flavor-block {
      display: flex;
      flex-direction: column;
      gap: 0.55rem;
      padding-top: 0.25rem;
    }

    .hf-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
      font-size: 0.76rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--color-muted-foreground);
    }

    .stock-pill {
      color: #34d399;
      background: rgba(16, 185, 129, 0.12);
      border: 1px solid rgba(16, 185, 129, 0.26);
      padding: 0.14rem 0.55rem;
      border-radius: 999px;
      font-size: 0.72rem;
      text-transform: none;
      letter-spacing: 0;
    }

    .hf-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 0.45rem;
    }

    .hf-pill {
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      min-height: 38px;
      padding: 0.35rem 0.8rem;
      border-radius: 999px;
      border: 1px solid var(--color-border-strong);
      background: rgba(255, 255, 255, 0.03);
      color: var(--color-secondary);
      font-size: 0.82rem;
      font-weight: 500;

      &.active {
        background: rgba(212, 175, 55, 0.14);
        border-color: var(--color-accent);
        color: #ffffff;
        font-weight: 600;
      }
    }

    .flavor-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      flex-shrink: 0;
    }

    .hero-cta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 1rem;
      padding-top: 0.35rem;
    }

    .hero-price {
      display: flex;
      flex-direction: column;
      gap: 0.1rem;
      .price-caption {
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: var(--color-muted-foreground);
      }
      strong {
        font-size: 1.65rem;
        font-weight: 700;
        color: #ffffff;
        line-height: 1.1;
      }
    }

    .cta-buttons {
      display: flex;
      align-items: center;
      gap: 0.6rem;
      flex-wrap: wrap;
    }

    ::ng-deep .aeron-primary-btn {
      background: var(--color-accent) !important;
      border-color: var(--color-accent) !important;
      color: #08080a !important;
      font-weight: 700 !important;
      padding-inline: 1.25rem !important;
      min-height: 44px !important;
      border-radius: 10px !important;
    }

    .gold-link-btn,
    .ghost-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.45rem;
      min-height: 44px;
      padding: 0.55rem 1.15rem;
      border-radius: 10px;
      font-size: 0.86rem;
      font-weight: 600;
      text-decoration: none;
    }

    .gold-link-btn {
      background: var(--color-accent);
      color: #08080a;
    }

    .ghost-btn {
      border: 1px solid var(--color-border-strong);
      background: rgba(255, 255, 255, 0.04);
      color: #f4f4f6;
    }

    .spec-strip {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 0.75rem;
      padding-top: 1rem;
      margin-top: 0.25rem;
      border-top: 1px solid var(--color-border);
    }

    .spec-item {
      display: flex;
      flex-direction: column;
      gap: 0.15rem;
      .spec-label {
        font-size: 0.68rem;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: var(--color-muted-foreground);
      }
      .spec-val {
        font-size: 0.8rem;
        font-weight: 600;
        color: var(--color-secondary);
      }
    }

    /* Right: 3D Studio Stage */
    .stage-wrap {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      min-width: 0;
    }

    .stage-canvas {
      position: relative;
      width: 100%;
      height: 410px;
      border-radius: 16px;
      background: radial-gradient(circle at 50% 48%, #18181f 0%, #0d0d11 62%, #09090c 100%);
      border: 1px solid var(--color-border);
      overflow: hidden;
      cursor: grab;
      touch-action: pan-y;

      &.dragging {
        cursor: grabbing;
      }
    }

    .webgl-fallback {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 1rem;
      color: var(--color-muted-foreground);
      font-size: 0.75rem;
      letter-spacing: 0.12em;
    }

    .fallback-monolith {
      width: 72px;
      height: 210px;
      border-radius: 26px;
      background: linear-gradient(155deg, #2b2b34 0%, #111115 55%, #2a2418 100%);
      border: 1px solid rgba(212, 175, 55, 0.45);
      box-shadow: 0 24px 50px rgba(0, 0, 0, 0.65);
    }

    .model-loading {
      position: absolute;
      bottom: 0.75rem;
      left: 50%;
      transform: translateX(-50%);
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
      padding: 0.35rem 0.75rem;
      border-radius: 999px;
      background: rgba(8, 8, 10, 0.85);
      border: 1px solid var(--color-border-strong);
      color: var(--color-accent);
      font-size: 0.72rem;
      pointer-events: none;
    }

    .custom-3d-badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.32rem 0.75rem;
      border-radius: 999px;
      background: rgba(212, 175, 55, 0.12);
      border: 1px solid rgba(212, 175, 55, 0.32);
      color: var(--color-accent);
      font-size: 0.72rem;
      font-weight: 600;
    }

    .stage-hud {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.5rem;
    }

    .finish-swatches {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      padding: 3px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid var(--color-border);
    }

    .finish-btn {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: 36px;
      padding: 0.3rem 0.7rem;
      border-radius: 999px;
      border: 1px solid transparent;
      background: transparent;
      color: var(--color-muted-foreground);
      font-size: 0.75rem;
      font-weight: 600;

      &.active {
        background: rgba(255, 255, 255, 0.09);
        border-color: var(--color-border-strong);
        color: #ffffff;
      }
    }

    .swatch-dot {
      width: 10px;
      height: 10px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.35);
    }

    .drag-hint {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      font-size: 0.72rem;
      color: var(--color-muted-foreground);
      i { color: var(--color-accent); font-size: 0.72rem; }
    }

    @media (hover: hover) and (pointer: fine) {
      .hf-pill:hover:not(.active) {
        border-color: rgba(255, 255, 255, 0.3);
        color: #ffffff;
      }
      .ghost-btn:hover {
        border-color: var(--color-accent);
        background: rgba(212, 175, 55, 0.12);
      }
      ::ng-deep .aeron-primary-btn:hover {
        background: var(--color-accent-hover) !important;
        border-color: var(--color-accent-hover) !important;
      }
    }

    @media (max-width: 920px) {
      .hero-grid {
        grid-template-columns: minmax(0, 1fr);
        padding: 1.25rem;
        gap: 1.25rem;
      }
      .stage-wrap {
        order: -1;
      }
      .stage-canvas {
        height: 300px;
      }
      .spec-strip {
        grid-template-columns: 1fr;
        gap: 0.55rem;
      }
      .spec-item {
        flex-direction: row;
        justify-content: space-between;
        align-items: center;
      }
    }
  `,
})
export class Featured3dHeroComponent implements AfterViewInit, OnChanges, OnDestroy {
  @ViewChild('canvasHost') canvasHost?: ElementRef<HTMLDivElement>;

  @Input() product: Product | null = null;
  @Input() selectedVariant: ProductVariant | null = null;

  @Output() variantChange = new EventEmitter<number>();
  @Output() addToBag = new EventEmitter<void>();

  private readonly ngZone = inject(NgZone);

  readonly finishes = FINISH_PRESETS;
  readonly activeFinish = signal<FinishPreset['id']>('obsidian');
  readonly isDragging = signal(false);
  readonly webglFailed = signal(false);
  readonly hasCustomModel = signal(false);
  readonly modelLoading = signal(false);

  private renderer?: THREE.WebGLRenderer;
  private scene?: THREE.Scene;
  private camera?: THREE.PerspectiveCamera;
  private pmrem?: THREE.PMREMGenerator;
  private envRT?: THREE.WebGLRenderTarget;
  private deviceGroup?: THREE.Group;
  private proceduralGroup?: THREE.Group;
  private customModelRoot?: THREE.Object3D;
  private loadedModelUrl: string | null = null;
  private readonly gltfLoader = new GLTFLoader();
  private bodyMat?: THREE.MeshPhysicalMaterial;
  private collarMat?: THREE.MeshPhysicalMaterial;
  private liquidMat?: THREE.MeshPhysicalMaterial;
  private ledMat?: THREE.MeshStandardMaterial;
  private rimLight?: THREE.PointLight;
  private haloRingMat?: THREE.MeshBasicMaterial;

  private targetAccentColor = new THREE.Color(0xd4af37);
  private currentAccentColor = new THREE.Color(0xd4af37);

  private rafId: number | null = null;
  private resizeObserver?: ResizeObserver;
  private intersectionObserver?: IntersectionObserver;
  private isVisible = true;
  private reducedMotion = false;

  // Interactive rotation state (outside Angular zone)
  private dragging = false;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private targetRotY = -0.35;
  private targetRotX = 0.08;
  private rotY = -0.35;
  private rotX = 0.08;
  private velY = 0;
  private velX = 0;
  private hoverParallaxX = 0;
  private hoverParallaxY = 0;
  private clock = new THREE.Clock();

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['selectedVariant'] || changes['product']) {
      const flavor = this.selectedVariant?.flavor ?? this.product?.variants?.[0]?.flavor ?? '';
      this.targetAccentColor.set(this.flavorHex(flavor));
    }
    if (changes['product'] && this.deviceGroup) {
      this.syncCustomModel(this.product?.model_3d_url ?? null);
    }
  }

  ngAfterViewInit(): void {
    this.reducedMotion =
      typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flavor = this.selectedVariant?.flavor ?? this.product?.variants?.[0]?.flavor ?? '';
    this.targetAccentColor.set(this.flavorHex(flavor));
    this.currentAccentColor.copy(this.targetAccentColor);

    this.ngZone.runOutsideAngular(() => {
      this.initThreeScene();
    });
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.intersectionObserver?.disconnect();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }

    if (this.scene) {
      this.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }
    this.envRT?.dispose();
    this.pmrem?.dispose();
    if (this.renderer) {
      this.renderer.dispose();
      this.renderer.domElement.remove();
    }
  }

  selectFinish(preset: FinishPreset): void {
    this.activeFinish.set(preset.id);
    if (this.bodyMat) {
      this.bodyMat.color.setHex(preset.bodyColor);
      this.bodyMat.metalness = preset.metalness;
      this.bodyMat.roughness = preset.roughness;
      this.bodyMat.clearcoat = preset.clearcoat;
    }
    if (this.collarMat) {
      this.collarMat.color.setHex(preset.collarColor);
    }
  }

  flavorHex(flavor: string): string {
    const f = flavor.toLowerCase();
    if (f.includes('menthol') || f.includes('mint') || f.includes('ice') || f.includes('cool')) return '#38bdf8';
    if (f.includes('straw') || f.includes('berry') || f.includes('cherry') || f.includes('watermelon')) return '#fb7185';
    if (f.includes('bubble') || f.includes('cotton') || f.includes('lychee')) return '#e879f9';
    if (f.includes('grape') || f.includes('taro') || f.includes('plum')) return '#a78bfa';
    if (f.includes('mango') || f.includes('peach') || f.includes('orange') || f.includes('lemon')) return '#f59e0b';
    if (f.includes('apple') || f.includes('melon') || f.includes('kiwi') || f.includes('lime')) return '#34d399';
    return '#d4af37';
  }

  onPointerDown(e: PointerEvent): void {
    if (!this.canvasHost) return;
    this.dragging = true;
    this.isDragging.set(true);
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.velX = 0;
    this.velY = 0;
    this.canvasHost.nativeElement.setPointerCapture?.(e.pointerId);
  }

  onPointerMove(e: PointerEvent): void {
    if (!this.canvasHost) return;
    const rect = this.canvasHost.nativeElement.getBoundingClientRect();

    if (this.dragging) {
      const dx = e.clientX - this.pointerStartX;
      const dy = e.clientY - this.pointerStartY;
      this.pointerStartX = e.clientX;
      this.pointerStartY = e.clientY;

      this.velY = dx * 0.011;
      this.velX = dy * 0.007;
      this.targetRotY += this.velY;
      this.targetRotX = Math.max(-0.55, Math.min(0.55, this.targetRotX + this.velX));
      return;
    }

    // Subtle cursor parallax on fine pointers
    if (e.pointerType === 'mouse' && rect.width > 0 && rect.height > 0) {
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      this.hoverParallaxX = nx * 0.14;
      this.hoverParallaxY = ny * 0.08;
    }
  }

  onPointerUp(e: PointerEvent): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.isDragging.set(false);
    this.canvasHost?.nativeElement.releasePointerCapture?.(e.pointerId);
  }

  onPointerLeave(): void {
    this.hoverParallaxX = 0;
    this.hoverParallaxY = 0;
  }

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
    } else if (this.isVisible && this.rafId === null) {
      this.clock.getDelta();
      this.animate();
    }
  };

  private initThreeScene(): void {
    const host = this.canvasHost?.nativeElement;
    if (!host) return;

    try {
      const width = Math.max(host.clientWidth, 300);
      const height = Math.max(host.clientHeight, 280);

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      host.appendChild(renderer.domElement);
      this.renderer = renderer;

      const scene = new THREE.Scene();
      this.scene = scene;

      // Studio IBL reflections via RoomEnvironment (zero external HDR file latency)
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envRT.texture;
      this.pmrem = pmrem;
      this.envRT = envRT;

      const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
      camera.position.set(0, 0.15, 6.2);
      this.camera = camera;

      // Three-point studio lighting rig
      const keyLight = new THREE.DirectionalLight(0xfff5e4, 2.2);
      keyLight.position.set(4, 6, 5);
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight(0xa5b4fc, 0.85);
      fillLight.position.set(-5, 2, 3);
      scene.add(fillLight);

      const rimLight = new THREE.PointLight(this.currentAccentColor.getHex(), 3.2, 10);
      rimLight.position.set(-2.2, 1.5, -2.6);
      scene.add(rimLight);
      this.rimLight = rimLight;

      this.buildHardwareModel(scene);
      this.syncCustomModel(this.product?.model_3d_url ?? null);

      // Pause/resume cleanly based on viewport visibility and tab visibility
      document.addEventListener('visibilitychange', this.onVisibilityChange);

      if (typeof IntersectionObserver !== 'undefined') {
        this.intersectionObserver = new IntersectionObserver(
          (entries) => {
            const visible = entries[0]?.isIntersecting ?? true;
            this.isVisible = visible;
            if (visible && !document.hidden && this.rafId === null) {
              this.clock.getDelta();
              this.animate();
            } else if (!visible && this.rafId !== null) {
              cancelAnimationFrame(this.rafId);
              this.rafId = null;
            }
          },
          { threshold: 0.05 },
        );
        this.intersectionObserver.observe(host);
      }

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.handleResize());
        this.resizeObserver.observe(host);
      }

      this.animate();
    } catch {
      this.ngZone.run(() => this.webglFailed.set(true));
    }
  }

  private buildHardwareModel(scene: THREE.Scene): void {
    const group = new THREE.Group();
    this.deviceGroup = group;

    const proc = new THREE.Group();
    this.proceduralGroup = proc;
    group.add(proc);

    const finish = FINISH_PRESETS[0];

    // Helper: rounded stadium shape for extruded sleek unibody
    const makeStadiumShape = (w: number, d: number, r: number): THREE.Shape => {
      const s = new THREE.Shape();
      const hw = w / 2;
      const hd = d / 2;
      s.moveTo(-hw + r, -hd);
      s.lineTo(hw - r, -hd);
      s.quadraticCurveTo(hw, -hd, hw, -hd + r);
      s.lineTo(hw, hd - r);
      s.quadraticCurveTo(hw, hd, hw - r, hd);
      s.lineTo(-hw + r, hd);
      s.quadraticCurveTo(-hw, hd, -hw, hd - r);
      s.lineTo(-hw, -hd + r);
      s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      return s;
    };

    // 1. Lower Anodized Unibody Chassis
    const bodyGeo = new THREE.ExtrudeGeometry(makeStadiumShape(0.86, 0.42, 0.19), {
      depth: 2.05,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.045,
      bevelSegments: 5,
      curveSegments: 24,
    });
    bodyGeo.rotateX(-Math.PI / 2);
    bodyGeo.center();

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: finish.bodyColor,
      metalness: finish.metalness,
      roughness: finish.roughness,
      clearcoat: finish.clearcoat,
      clearcoatRoughness: 0.15,
    });
    this.bodyMat = bodyMat;

    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.position.y = -0.42;
    proc.add(bodyMesh);

    // 2. Machined Champagne Accent Collar
    const collarGeo = new THREE.ExtrudeGeometry(makeStadiumShape(0.89, 0.44, 0.2), {
      depth: 0.11,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 24,
    });
    collarGeo.rotateX(-Math.PI / 2);
    collarGeo.center();

    const collarMat = new THREE.MeshPhysicalMaterial({
      color: finish.collarColor,
      metalness: 0.96,
      roughness: 0.16,
      clearcoat: 0.5,
    });
    this.collarMat = collarMat;

    const collarMesh = new THREE.Mesh(collarGeo, collarMat);
    collarMesh.position.y = 0.68;
    proc.add(collarMesh);

    // 3. Smoked Translucent Pod Cartridge
    const podGeo = new THREE.ExtrudeGeometry(makeStadiumShape(0.78, 0.36, 0.16), {
      depth: 0.68,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 4,
      curveSegments: 24,
    });
    podGeo.rotateX(-Math.PI / 2);
    podGeo.center();

    const podMat = new THREE.MeshPhysicalMaterial({
      color: 0x1e2028,
      metalness: 0.08,
      roughness: 0.09,
      transparent: true,
      opacity: 0.62,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });
    const podMesh = new THREE.Mesh(podGeo, podMat);
    podMesh.position.y = 1.08;
    proc.add(podMesh);

    // 4. Inner E-Liquid Core (dynamically shifts tint per selected flavor)
    const liquidGeo = new THREE.ExtrudeGeometry(makeStadiumShape(0.64, 0.25, 0.11), {
      depth: 0.46,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.015,
      bevelSegments: 3,
      curveSegments: 18,
    });
    liquidGeo.rotateX(-Math.PI / 2);
    liquidGeo.center();

    const liquidMat = new THREE.MeshPhysicalMaterial({
      color: this.currentAccentColor,
      emissive: this.currentAccentColor,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88,
    });
    this.liquidMat = liquidMat;

    const liquidMesh = new THREE.Mesh(liquidGeo, liquidMat);
    liquidMesh.position.y = 0.99;
    proc.add(liquidMesh);

    // Internal ceramic center chimney
    const chimneyGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.64, 20);
    const chimneyMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.2 });
    const chimney = new THREE.Mesh(chimneyGeo, chimneyMat);
    chimney.position.y = 1.08;
    proc.add(chimney);

    // 5. Ergonomic Tapered Matte Ceramic Mouthpiece
    const mouthGeo = new THREE.ExtrudeGeometry(makeStadiumShape(0.6, 0.28, 0.13), {
      depth: 0.4,
      bevelEnabled: true,
      bevelThickness: 0.05,
      bevelSize: 0.035,
      bevelSegments: 5,
      curveSegments: 22,
    });
    mouthGeo.rotateX(-Math.PI / 2);
    mouthGeo.center();

    const mouthMat = new THREE.MeshPhysicalMaterial({
      color: 0x121216,
      metalness: 0.18,
      roughness: 0.46,
      clearcoat: 0.25,
    });
    const mouthMesh = new THREE.Mesh(mouthGeo, mouthMat);
    mouthMesh.position.y = 1.62;
    proc.add(mouthMesh);

    // 6. Front Recessed Breathing Telemetry LED Bar
    const ledHousingGeo = new THREE.BoxGeometry(0.11, 0.56, 0.03);
    const ledHousingMat = new THREE.MeshStandardMaterial({ color: 0x09090b, metalness: 0.5, roughness: 0.5 });
    const ledHousing = new THREE.Mesh(ledHousingGeo, ledHousingMat);
    ledHousing.position.set(0, -0.1, 0.25);
    proc.add(ledHousing);

    const ledGeo = new THREE.BoxGeometry(0.045, 0.44, 0.025);
    const ledMat = new THREE.MeshStandardMaterial({
      color: this.currentAccentColor,
      emissive: this.currentAccentColor,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    this.ledMat = ledMat;

    const ledMesh = new THREE.Mesh(ledGeo, ledMat);
    ledMesh.position.set(0, -0.1, 0.262);
    proc.add(ledMesh);

    // 7. Side Airflow Slot & Bottom USB-C Port Bezel
    const slotGeo = new THREE.BoxGeometry(0.03, 0.22, 0.07);
    const darkSlotMat = new THREE.MeshStandardMaterial({ color: 0x060608, metalness: 0.8, roughness: 0.4 });
    const leftSlot = new THREE.Mesh(slotGeo, darkSlotMat);
    leftSlot.position.set(-0.47, 0.24, 0);
    proc.add(leftSlot);

    const rightSlot = new THREE.Mesh(slotGeo, darkSlotMat);
    rightSlot.position.set(0.47, 0.24, 0);
    proc.add(rightSlot);

    const usbGeo = new THREE.BoxGeometry(0.24, 0.03, 0.08);
    const usbMesh = new THREE.Mesh(usbGeo, darkSlotMat);
    usbMesh.position.set(0, -1.5, 0);
    proc.add(usbMesh);

    // Slight architectural hero tilt
    group.rotation.z = -0.11;
    group.rotation.y = this.rotY;
    group.rotation.x = this.rotX;
    group.position.y = -0.05;
    scene.add(group);

    // 8. Precision Floor Halo Ring (anchors the floating hardware)
    const ringGeo = new THREE.RingGeometry(1.12, 1.155, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: this.currentAccentColor,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    });
    this.haloRingMat = haloRingMat;
    const ringMesh = new THREE.Mesh(ringGeo, haloRingMat);
    ringMesh.position.y = -1.78;
    scene.add(ringMesh);
  }

  private syncCustomModel(url: string | null): void {
    if (!this.deviceGroup) return;
    if (url === this.loadedModelUrl) return;
    this.loadedModelUrl = url;

    // Clean up previous custom model if any
    if (this.customModelRoot) {
      this.disposeObject(this.customModelRoot);
      this.deviceGroup.remove(this.customModelRoot);
      this.customModelRoot = undefined;
    }

    if (!url) {
      if (this.proceduralGroup) this.proceduralGroup.visible = true;
      this.ngZone.run(() => {
        this.hasCustomModel.set(false);
        this.modelLoading.set(false);
      });
      return;
    }

    this.ngZone.run(() => this.modelLoading.set(true));

    this.gltfLoader.load(
      url,
      (gltf) => {
        // Ignore stale load if user switched products while downloading
        if (this.loadedModelUrl !== url || !this.deviceGroup) {
          this.disposeObject(gltf.scene);
          return;
        }

        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const scale = 3.1 / maxDim;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -center.y * scale, -center.z * scale);

        const wrapper = new THREE.Group();
        wrapper.add(model);
        this.customModelRoot = wrapper;
        this.deviceGroup.add(wrapper);

        if (this.proceduralGroup) this.proceduralGroup.visible = false;
        this.ngZone.run(() => {
          this.hasCustomModel.set(true);
          this.modelLoading.set(false);
        });
      },
      undefined,
      () => {
        if (this.proceduralGroup) this.proceduralGroup.visible = true;
        this.ngZone.run(() => {
          this.hasCustomModel.set(false);
          this.modelLoading.set(false);
        });
      },
    );
  }

  private disposeObject(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          for (const key of Object.keys(m)) {
            const val = (m as unknown as Record<string, unknown>)[key];
            if (val && typeof val === 'object' && 'isTexture' in val && typeof (val as THREE.Texture).dispose === 'function') {
              (val as THREE.Texture).dispose();
            }
          }
          m.dispose();
        }
      }
    });
  }

  private handleResize(): void {
    const host = this.canvasHost?.nativeElement;
    if (!host || !this.renderer || !this.camera) return;
    const width = Math.max(host.clientWidth, 260);
    const height = Math.max(host.clientHeight, 260);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate = (): void => {
    this.rafId = requestAnimationFrame(this.animate);
    if (!this.renderer || !this.scene || !this.camera || !this.deviceGroup) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const t = this.clock.elapsedTime;

    // Smooth flavor accent tint interpolation
    this.currentAccentColor.lerp(this.targetAccentColor, Math.min(1, dt * 6));
    this.liquidMat?.color.copy(this.currentAccentColor);
    this.liquidMat?.emissive.copy(this.currentAccentColor);
    this.ledMat?.color.copy(this.currentAccentColor);
    this.ledMat?.emissive.copy(this.currentAccentColor);
    this.rimLight?.color.copy(this.currentAccentColor);
    this.haloRingMat?.color.copy(this.currentAccentColor);

    if (this.ledMat && !this.reducedMotion) {
      this.ledMat.emissiveIntensity = 1.15 + Math.sin(t * 2.2) * 0.45;
    }

    if (!this.dragging) {
      if (!this.reducedMotion) {
        this.targetRotY += dt * 0.32;
        this.deviceGroup.position.y = -0.05 + Math.sin(t * 1.45) * 0.075;
      }
      // Gently decay throw velocity
      this.velY *= 0.92;
      this.velX *= 0.92;
      this.targetRotY += this.velY;
      this.targetRotX = Math.max(-0.55, Math.min(0.55, this.targetRotX + this.velX));
    }

    const desiredY = this.targetRotY + this.hoverParallaxX;
    const desiredX = this.targetRotX + this.hoverParallaxY;
    this.rotY += (desiredY - this.rotY) * Math.min(1, dt * 9);
    this.rotX += (desiredX - this.rotX) * Math.min(1, dt * 9);

    this.deviceGroup.rotation.y = this.rotY;
    this.deviceGroup.rotation.x = this.rotX;

    this.renderer.render(this.scene, this.camera);
  };
}
