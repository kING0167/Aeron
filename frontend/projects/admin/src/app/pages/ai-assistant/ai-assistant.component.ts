import { DatePipe, JsonPipe } from '@angular/common';
import { Component, ElementRef, inject, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { AiStateService } from '../../services/ai-state.service';

@Component({
  selector: 'app-ai-assistant',
  imports: [DatePipe, JsonPipe, FormsModule, ButtonModule, DialogModule, InputTextModule, SelectModule, TabsModule, TagModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Private AI Business Assistant</h1>
        <p>
          {{ ai.status()?.provider === 'gemini' ? 'Google Gemini API' : 'Local Ollama' }} tool-calling assistant.
          Runs in the background while you browse other tabs; write actions require your approval.
        </p>
      </div>
      <div class="head-right">
        @if (ai.status(); as st) {
          <span class="ollama-pill" [class.online]="st.ollama.online">
            <span class="dot"></span>
            {{ (st.provider === 'gemini' ? 'GEMINI' : 'OLLAMA') + (st.ollama.online ? ' ONLINE' : ' OFFLINE') }}
          </span>
          @if (ai.chatModels().length > 0) {
            <p-select
              [options]="ai.chatModels()"
              [ngModel]="ai.selectedModel()"
              (onChange)="ai.switchModel($event.value)"
              placeholder="Select model"
              styleClass="model-select"
              ariaLabel="Select AI model"
            />
          }
        }
        <p-button
          icon="pi pi-file"
          severity="secondary"
          [outlined]="true"
          size="small"
          ariaLabel="AI Capabilities & Commands Guide"
          title="AI Capabilities & Commands Guide"
          (onClick)="guideOpen = true"
        />
        <p-button label="New Chat" icon="pi pi-plus" size="small" (onClick)="ai.newConversation()" />
      </div>
    </div>

    <div class="ai-layout">
      <!-- Conversations Rail -->
      <aside class="ops-panel conv-rail">
        <div class="rail-title">Conversations</div>
        <div class="conv-list">
          @for (c of ai.conversations(); track c.id) {
            <div class="conv-row" [class.active]="ai.activeConversation()?.id === c.id">
              <button
                type="button"
                class="conv-item"
                (click)="ai.selectConversation(c.id)"
              >
                <div class="conv-title-row">
                  <strong>{{ c.title }}</strong>
                  @if (ai.sending() && ai.sendingConversationId() === c.id) {
                    <i class="pi pi-spin pi-spinner conv-spin" aria-label="Processing"></i>
                  }
                </div>
                <span class="muted">{{ c.updated_at | date: 'short' }}</span>
              </button>
              <button
                type="button"
                class="conv-del"
                [disabled]="ai.sending() && ai.sendingConversationId() === c.id"
                [attr.aria-label]="'Delete conversation ' + c.title"
                (click)="onDelete($event, c.id)"
              >
                <i class="pi pi-trash" aria-hidden="true"></i>
              </button>
            </div>
          } @empty {
            <p class="muted">Start a new chat to query stock, sales, or prepare business actions.</p>
          }
        </div>
      </aside>

      <!-- Main Chat Canvas -->
      <section class="ops-panel chat-panel">
        <div class="chat-top">
          <strong>{{ ai.activeConversation()?.title || 'Business Assistant' }}</strong>
          <div class="quick-prompts">
            @for (q of quickPrompts; track q) {
              <button type="button" class="prompt-chip" [disabled]="ai.sending()" (click)="useQuickPrompt(q)">{{ q }}</button>
            }
          </div>
        </div>

        <div class="chat-feed">
          @for (m of ai.activeConversation()?.messages || []; track m.id) {
            @if (m.role === 'user' || (m.role === 'assistant' && m.content)) {
              <div class="bubble" [class.user]="m.role === 'user'" [class.assistant]="m.role === 'assistant'">
                <div class="bubble-role">{{ m.role === 'user' ? 'Owner' : 'AI Assistant' }}</div>
                @if (m.role === 'assistant') {
                  <div class="bubble-md" [innerHTML]="renderMarkdown(m.content || '')"></div>
                } @else {
                  <div class="bubble-text">{{ m.content }}</div>
                }
              </div>
            } @else if (m.role === 'tool') {
              <div class="tool-badge">
                <i class="pi pi-wrench" aria-hidden="true"></i>
                <span>Tool executed:</span>
                <code>{{ m.tool_name }}</code>
              </div>
            }
          } @empty {
            @if (!isCurrentSending()) {
              <div class="empty-chat">
                <div class="ai-emblem"><i class="pi pi-sparkles" aria-hidden="true"></i></div>
                <h3>Ready to Help Run Your Shop</h3>
                <p>
                  Ask for live flavor stock counts, low-stock alerts, daily/monthly sales &amp; net profit,
                  or ask me to draft a stock adjustment, purchase order, price change, or customer SMS notice.
                </p>
              </div>
            }
          }

          @if (isCurrentSending()) {
            @if (ai.pendingPrompt(); as prompt) {
              <div class="bubble user">
                <div class="bubble-role">Owner</div>
                <div class="bubble-text">{{ prompt }}</div>
              </div>
            }
            <div class="thinking-banner" role="status">
              <i class="pi pi-spin pi-spinner" aria-hidden="true"></i>
              <div>
                <strong>AI is processing your request...</strong>
                <div class="muted">You can freely browse POS, Orders, or Catalog — this will keep running and notify you when ready.</div>
              </div>
            </div>
          }
        </div>

        <form (ngSubmit)="send()" class="chat-input">
          <textarea
            #draftInput
            [(ngModel)]="draft"
            name="draft"
            rows="1"
            class="chat-textarea"
            placeholder="Ask about stock, sales, profit, or propose an action..."
            [disabled]="ai.sending()"
            (input)="autoResizeDraft()"
            (keydown)="onDraftKeydown($event)"
          ></textarea>
          <p-button type="submit" label="Send" icon="pi pi-send" [loading]="ai.sending()" [disabled]="!draft.trim() || ai.sending()" />
        </form>
      </section>

      <!-- Pending Approvals Rail -->
      <aside class="ops-panel approval-rail">
        <div class="rail-head">
          <span class="rail-title">Pending Approvals</span>
          <span class="count-pill mono">{{ ai.pendingActions().length }}</span>
        </div>

        <div class="actions-stack">
          @for (a of ai.pendingActions(); track a.id) {
            <div class="action-card">
              <div class="action-top">
                <p-tag [value]="a.tool_name" severity="warn" />
                <span class="muted mono">#{{ a.id }}</span>
              </div>
              <div class="action-summary"><strong>{{ a.summary }}</strong></div>
              <pre class="payload-box mono">{{ a.payload | json }}</pre>
              <div class="action-btns">
                <p-button label="Approve" icon="pi pi-check" size="small" severity="success" (onClick)="ai.approveAction(a.id)" />
                <p-button label="Reject" icon="pi pi-times" size="small" severity="danger" [outlined]="true" (onClick)="ai.rejectAction(a.id)" />
              </div>
            </div>
          } @empty {
            <div class="empty-approvals">
              <i class="pi pi-shield" aria-hidden="true"></i>
              <p>No pending write actions. Proposals appear here for your approval before anything changes.</p>
            </div>
          }
        </div>
      </aside>
    </div>

    <!-- AI Capabilities & Commands Reference Dialog -->
    <p-dialog
      [(visible)]="guideOpen"
      header="AI Assistant Capabilities & Commands"
      [modal]="true"
      [dismissableMask]="true"
      [style]="{ width: '760px', maxWidth: '95vw' }"
    >
      <div class="guide-intro">
        <i class="pi pi-sparkles" aria-hidden="true"></i>
        <span>
          Understands <strong>English &amp; Taglish</strong> and reads your live PostgreSQL store data on every message.
          Click <strong>Use Example</strong> on any item below to pre-fill the chat input.
        </span>
      </div>

      <p-tabs value="0">
        <p-tablist>
          <p-tab value="0">Store Actions (7 · Approval Required)</p-tab>
          <p-tab value="1">Live Queries &amp; Analytics (8 · Instant)</p-tab>
        </p-tablist>

        <p-tabpanels>
          <p-tabpanel value="0">
            <div class="guide-banner warn">
              <i class="pi pi-shield" aria-hidden="true"></i>
              <span>For safety, the AI never modifies your store or sends SMS directly — every action goes to <strong>Pending Approvals</strong> until you click <strong>Approve</strong>.</span>
            </div>
            <div class="guide-grid">
              @for (item of actionCapabilities; track item.tool) {
                <div class="guide-card">
                  <div class="guide-card-top">
                    <div class="guide-card-title">
                      <i [class]="item.icon" aria-hidden="true"></i>
                      <strong>{{ item.title }}</strong>
                    </div>
                    <code class="tool-code">{{ item.tool }}</code>
                  </div>
                  <p class="guide-desc">{{ item.description }}</p>
                  <div class="guide-example-row">
                    <span class="guide-quote">"{{ item.example }}"</span>
                    <button type="button" class="use-ex-btn" (click)="fillExample(item.example)">
                      Use Example <i class="pi pi-arrow-right" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              }
            </div>
          </p-tabpanel>

          <p-tabpanel value="1">
            <div class="guide-banner info">
              <i class="pi pi-bolt" aria-hidden="true"></i>
              <span>Answered instantly using your live catalog, inventory, orders, expenses, customers, suppliers, and Storefront URL from Settings.</span>
            </div>
            <div class="guide-grid">
              @for (item of readCapabilities; track item.tool) {
                <div class="guide-card">
                  <div class="guide-card-top">
                    <div class="guide-card-title">
                      <i [class]="item.icon" aria-hidden="true"></i>
                      <strong>{{ item.title }}</strong>
                    </div>
                    <code class="tool-code">{{ item.tool }}</code>
                  </div>
                  <p class="guide-desc">{{ item.description }}</p>
                  <div class="guide-example-row">
                    <span class="guide-quote">"{{ item.example }}"</span>
                    <button type="button" class="use-ex-btn" (click)="fillExample(item.example)">
                      Use Example <i class="pi pi-arrow-right" aria-hidden="true"></i>
                    </button>
                  </div>
                </div>
              }
            </div>
          </p-tabpanel>
        </p-tabpanels>
      </p-tabs>
    </p-dialog>
  `,
  styles: `
    .page-head { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h1 { margin: 0; font-size: 1.45rem; } p { margin: 0.2rem 0 0; font-size: 0.86rem; color: var(--text-secondary); } }
    .head-right { display: flex; align-items: center; gap: 0.7rem; flex-wrap: wrap; }
    .ollama-pill {
      display: inline-flex; align-items: center; gap: 0.45rem; padding: 0.35rem 0.75rem; border-radius: 999px;
      font-size: 0.74rem; font-weight: 700; font-family: var(--font-mono);
      background: #fffbeb; border: 1px solid #fde68a; color: #92400e;
      .dot { width: 7px; height: 7px; border-radius: 999px; background: #d97706; }
      &.online { background: #ecfdf5; border-color: #a7f3d0; color: #065f46; .dot { background: #10b981; } }
    }

    .ai-layout { display: grid; grid-template-columns: 255px minmax(0, 1fr) 315px; gap: 1rem; align-items: start; }
    @media (max-width: 1120px) { .ai-layout { grid-template-columns: minmax(0, 1fr); } }
    .ops-panel { min-width: 0; max-width: 100%; }

    .rail-title { font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-secondary); margin-bottom: 0.75rem; }
    .rail-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; .rail-title { margin-bottom: 0; } }
    .count-pill { padding: 0.12rem 0.5rem; border-radius: 999px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-size: 0.76rem; font-weight: 700; }

    .conv-list { display: flex; flex-direction: column; gap: 0.4rem; }
    .conv-row {
      display: flex; align-items: stretch; border: 1px solid var(--surface-border); border-radius: 9px;
      background: #ffffff; overflow: hidden; transition: border-color 150ms ease, background-color 150ms ease;
      &.active { border-color: #1e40af; background: #eff6ff; color: #1e3a8a; }
    }
    .conv-item {
      flex: 1; min-width: 0; text-align: left; padding: 0.6rem 0.7rem; border: none; background: transparent;
      display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.84rem; color: inherit;
    }
    .conv-title-row {
      display: flex; align-items: center; justify-content: space-between; gap: 0.4rem;
      strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    }
    .conv-spin { font-size: 0.78rem; color: #1e40af; flex-shrink: 0; }
    .conv-del {
      width: 38px; border: none; border-left: 1px solid var(--surface-border); background: transparent;
      color: #94a3b8; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      transition: color 150ms ease, background-color 150ms ease;
      &:disabled { opacity: 0.35; cursor: not-allowed; }
    }
    @media (hover: hover) and (pointer: fine) {
      .conv-row:hover { border-color: #93c5fd; }
      .conv-del:hover:not(:disabled) { color: #dc2626; background: #fef2f2; }
      .prompt-chip:hover:not(:disabled) { border-color: #3b82f6; background: #eff6ff; color: #1e40af; }
    }

    .chat-panel { display: flex; flex-direction: column; gap: 0.85rem; }
    .chat-top { padding-bottom: 0.75rem; border-bottom: 1px solid var(--surface-border); display: flex; flex-direction: column; gap: 0.6rem; }
    .quick-prompts { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .prompt-chip {
      padding: 0.32rem 0.7rem; border-radius: 999px; border: 1px solid var(--surface-border);
      background: #f8fafc; color: #334155; font-size: 0.78rem; font-weight: 500;
      transition: border-color 150ms ease, background-color 150ms ease;
      &:disabled { opacity: 0.5; cursor: not-allowed; }
    }

    .chat-feed { min-height: 390px; max-height: 58vh; overflow-y: auto; display: flex; flex-direction: column; gap: 0.65rem; padding: 0.25rem 0; }
    .bubble {
      padding: 0.75rem 1rem; border-radius: 12px; max-width: 86%;
      &.user { align-self: flex-end; background: #1e40af; color: #ffffff; }
      &.assistant { align-self: flex-start; background: #f8fafc; border: 1px solid var(--surface-border); color: var(--text-primary); }
    }
    .bubble-role { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.7; margin-bottom: 0.25rem; font-weight: 700; }
    .bubble-text { white-space: pre-wrap; font-size: 0.88rem; line-height: 1.5; }
    :host ::ng-deep .bubble-md {
      font-size: 0.88rem;
      line-height: 1.55;
      color: var(--text-primary);
      overflow-wrap: anywhere;

      p { margin: 0 0 0.6rem; &:last-child { margin-bottom: 0; } }
      h3, h4 { margin: 0.75rem 0 0.35rem; font-size: 0.94rem; font-weight: 700; color: #0f172a; &:first-child { margin-top: 0; } }
      ul, ol { margin: 0.25rem 0 0.65rem; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 0.3rem; &:last-child { margin-bottom: 0; } }
      li { line-height: 1.5; }
      strong { font-weight: 700; color: #0f172a; }
      code {
        font-family: var(--font-mono); font-size: 0.79rem; padding: 0.1rem 0.38rem;
        border-radius: 5px; background: #e2e8f0; color: #1e293b;
      }
      blockquote {
        margin: 0.5rem 0 0.65rem; padding: 0.55rem 0.8rem; border-left: 3px solid #2563eb;
        background: #eff6ff; border-radius: 0 8px 8px 0; color: #1e3a8a;
      }
      hr { border: none; border-top: 1px solid var(--surface-border); margin: 0.75rem 0; }
      a { color: #1d4ed8; font-weight: 600; text-decoration: underline; }
      .md-table-wrap { overflow-x: auto; margin: 0.5rem 0 0.7rem; }
      table {
        width: 100%; border-collapse: collapse; font-size: 0.82rem; background: #ffffff;
        border: 1px solid var(--surface-border); border-radius: 8px; overflow: hidden;
      }
      th, td { padding: 0.45rem 0.65rem; border-bottom: 1px solid #e2e8f0; text-align: left; }
      th { background: #f1f5f9; font-weight: 700; font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: #475569; }
      tr:last-child td { border-bottom: none; }
    }

    .thinking-banner {
      display: flex; align-items: flex-start; gap: 0.65rem; padding: 0.8rem 0.95rem; border-radius: 10px;
      background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; font-size: 0.84rem;
      i { margin-top: 0.15rem; font-size: 0.95rem; color: #1d4ed8; flex-shrink: 0; }
    }

    .tool-badge {
      display: inline-flex; align-items: center; gap: 0.4rem; align-self: flex-start;
      font-size: 0.76rem; color: #1e3a8a; padding: 0.25rem 0.6rem; background: #eff6ff;
      border: 1px solid #bfdbfe; border-radius: 7px;
    }

    .empty-chat {
      margin: auto; text-align: center; max-width: 420px; padding: 2rem 1rem;
      h3 { margin: 0.6rem 0 0.35rem; font-size: 1.08rem; }
      p { margin: 0; font-size: 0.85rem; color: var(--text-secondary); line-height: 1.55; }
    }

    .ai-emblem {
      width: 46px; height: 46px; margin: 0 auto; border-radius: 12px;
      background: #eff6ff; color: #1e40af; display: inline-flex; align-items: center; justify-content: center; font-size: 1.25rem;
    }

    .chat-input { display: flex; align-items: flex-end; gap: 0.5rem; padding-top: 0.5rem; border-top: 1px solid var(--surface-border); }
    .chat-textarea {
      flex: 1;
      min-width: 0;
      min-height: 40px;
      max-height: 160px;
      padding: 0.55rem 0.78rem;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #ffffff;
      color: var(--text-primary);
      font-family: inherit;
      font-size: 0.9rem;
      line-height: 1.45;
      resize: none;
      overflow-y: auto;
      white-space: pre-wrap;
      word-break: break-word;
      transition: border-color 150ms ease, box-shadow 150ms ease;

      &:focus {
        outline: none;
        border-color: var(--color-primary);
        box-shadow: 0 0 0 2px rgba(30, 64, 175, 0.14);
      }

      &:disabled {
        background: #f8fafc;
        opacity: 0.65;
      }
    }

    .actions-stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .action-card { border: 1px solid #fcd34d; background: #fffbeb; border-radius: 10px; padding: 0.8rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .action-top { display: flex; justify-content: space-between; align-items: center; }
    .action-summary { font-size: 0.86rem; color: #0f172a; }
    .payload-box { margin: 0; font-size: 0.72rem; background: #ffffff; padding: 0.5rem; border-radius: 6px; border: 1px solid #e2e8f0; overflow-x: auto; }
    .action-btns { display: flex; gap: 0.45rem; }
    .empty-approvals { text-align: center; padding: 1.5rem 0.5rem; color: var(--text-secondary); font-size: 0.82rem; i { font-size: 1.4rem; color: #94a3b8; margin-bottom: 0.4rem; } p { margin: 0; } }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }

    .guide-intro {
      display: flex; align-items: flex-start; gap: 0.55rem; padding: 0.7rem 0.9rem; margin-bottom: 0.85rem;
      border-radius: 10px; background: #f8fafc; border: 1px solid var(--surface-border);
      font-size: 0.83rem; color: var(--text-secondary); line-height: 1.45;
      i { color: #1e40af; margin-top: 0.15rem; flex-shrink: 0; }
      strong { color: var(--text-primary); }
    }
    .guide-banner {
      display: flex; align-items: flex-start; gap: 0.5rem; padding: 0.65rem 0.85rem; margin-bottom: 0.85rem;
      border-radius: 9px; font-size: 0.8rem; line-height: 1.45;
      i { margin-top: 0.12rem; flex-shrink: 0; }
      &.warn { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
      &.info { background: #eff6ff; border: 1px solid #bfdbfe; color: #1e3a8a; }
    }
    .guide-grid { display: flex; flex-direction: column; gap: 0.65rem; max-height: 52vh; overflow-y: auto; padding-right: 0.2rem; }
    .guide-card {
      padding: 0.8rem 0.95rem; border-radius: 10px; border: 1px solid var(--surface-border); background: #ffffff;
      display: flex; flex-direction: column; gap: 0.4rem;
    }
    .guide-card-top { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; flex-wrap: wrap; }
    .guide-card-title {
      display: flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; color: var(--text-primary);
      i { color: #1e40af; font-size: 0.92rem; }
    }
    .tool-code {
      font-size: 0.71rem; padding: 0.14rem 0.45rem; border-radius: 6px;
      background: #f1f5f9; color: #475569; border: 1px solid #e2e8f0;
    }
    .guide-desc { margin: 0; font-size: 0.81rem; color: var(--text-secondary); line-height: 1.4; }
    .guide-example-row {
      display: flex; justify-content: space-between; align-items: center; gap: 0.65rem; flex-wrap: wrap;
      padding-top: 0.35rem; border-top: 1px dashed #e2e8f0;
    }
    .guide-quote { font-size: 0.78rem; color: #334155; font-style: italic; flex: 1; min-width: 180px; }
    .use-ex-btn {
      display: inline-flex; align-items: center; gap: 0.3rem; padding: 0.28rem 0.65rem; border-radius: 7px;
      border: 1px solid #bfdbfe; background: #eff6ff; color: #1e40af;
      font-size: 0.76rem; font-weight: 600; cursor: pointer; white-space: nowrap;
      i { font-size: 0.68rem; }
      &:hover { background: #dbeafe; }
    }
  `,
})
export class AiAssistantComponent implements OnInit {
  @ViewChild('draftInput') draftInput?: ElementRef<HTMLTextAreaElement>;
  readonly ai = inject(AiStateService);

  draft = '';
  guideOpen = false;
  readonly quickPrompts = [
    'Which items are low on stock?',
    'Show daily sales and net profit',
    'What are our best sellers?',
    'List recent online orders',
  ];

  readonly actionCapabilities = [
    {
      title: 'Broadcast SMS to All Customers',
      tool: 'propose_sms_broadcast',
      icon: 'pi pi-megaphone',
      description: 'Drafts a factual new-stock or availability SMS (with your Storefront URL) to all active unblocked customers.',
      example: 'Send a new-stock SMS broadcast to all customers and include our storefront website link.',
    },
    {
      title: 'Direct SMS to One Customer',
      tool: 'propose_direct_sms',
      icon: 'pi pi-comment',
      description: 'Sends a direct text message to a specific customer or mobile number.',
      example: 'Send a direct SMS to Kingsly (09052321131) that his order is ready at Dropline Stall #10.',
    },
    {
      title: 'Stock Adjustment',
      tool: 'propose_stock_adjustment',
      icon: 'pi pi-sliders-h',
      description: 'Adds or deducts stock units for a specific product flavor/variant and posts to the stock ledger.',
      example: 'Prepare a +5 stock adjustment for BLACK ELITE 12,000 Banana because of found spare stock.',
    },
    {
      title: 'Log Operating Expense',
      tool: 'propose_expense',
      icon: 'pi pi-receipt',
      description: 'Records delivery gas, supplier shipping, packaging, rent, utilities, or other costs for true Net Profit.',
      example: 'Log a ₱150 delivery gas expense paid via cash today.',
    },
    {
      title: 'Price Update',
      tool: 'propose_price_change',
      icon: 'pi pi-tag',
      description: 'Updates the selling price (in PHP) of a product flavor or hardware item.',
      example: 'Change the selling price of BLACK ELITE 12,000 Melon to ₱220.',
    },
    {
      title: 'Order Status Update',
      tool: 'propose_order_status_update',
      icon: 'pi pi-shopping-bag',
      description: 'Confirms, marks out for delivery, marks ready at stall, delivers (with 18+ ID), or cancels an order by ORD-#.',
      example: 'Mark order ORD-20261214181007-ADBF as confirmed.',
    },
    {
      title: 'Supplier Purchase (Stock-In)',
      tool: 'propose_purchase',
      icon: 'pi pi-truck',
      description: 'Prepares a full supplier restock purchase receipt with quantities and unit costs.',
      example: 'Create a purchase proposal from our supplier for 10 units of BLACK ELITE 12,000 Banana at ₱74 each.',
    },
  ];

  readonly readCapabilities = [
    {
      title: 'Live Stock & Flavor Availability',
      tool: 'get_stock_levels',
      icon: 'pi pi-warehouse',
      description: 'Checks real-time on-hand, reserved, available units, prices, and cost prices across all products.',
      example: 'How many units of each BLACK ELITE 12,000 flavor are available right now?',
    },
    {
      title: 'Low-Stock & Out-of-Stock Alerts',
      tool: 'get_low_stock_items',
      icon: 'pi pi-exclamation-triangle',
      description: 'Lists every active product/flavor at or below its restock threshold.',
      example: 'Which flavors are low on stock or out of stock right now?',
    },
    {
      title: 'Sales, COGS, Expenses & Net Profit',
      tool: 'get_sales_and_profit_report',
      icon: 'pi pi-chart-line',
      description: 'Computes daily, weekly, or monthly sales, gross profit, operating expenses, true net profit, and Online vs. POS split.',
      example: 'Give me a summary of our sales, expenses, and net profit over the last 30 days.',
    },
    {
      title: 'Operating Expenses Breakdown',
      tool: 'get_expenses_summary',
      icon: 'pi pi-wallet',
      description: 'Breaks down operating expenses by category (delivery, shipping, packaging, rent, utilities, etc.).',
      example: 'Show our operating expenses breakdown by category this month.',
    },
    {
      title: 'Best Sellers & Profit Ranking',
      tool: 'get_best_sellers',
      icon: 'pi pi-star',
      description: 'Ranks top-selling products and flavors by units sold, revenue, and gross profit.',
      example: 'What are our top-selling flavors by units sold and profit?',
    },
    {
      title: 'Recent Orders & Specific Order Lookup',
      tool: 'list_recent_orders / get_order_details',
      icon: 'pi pi-list',
      description: 'Lists recent online & POS orders (including cancelled & failed deliveries) with line items, or inspects one ORD-#.',
      example: 'List our recent online orders with the products ordered and their current status.',
    },
    {
      title: 'Active Suppliers & Contact Info',
      tool: 'list_suppliers',
      icon: 'pi pi-building',
      description: 'Lists all active suppliers with their IDs, contact persons, and phone numbers.',
      example: 'List all our active suppliers and their contact numbers.',
    },
    {
      title: 'Store Profile, Website Link & Customers',
      tool: 'live_store_snapshot',
      icon: 'pi pi-globe',
      description: 'Knows your configured Storefront Website URL, Dropline Stall #10 details, hours, and active customer numbers.',
      example: 'What is our storefront website link and how many active customers do we have?',
    },
  ];

  ngOnInit(): void {
    this.ai.init();
  }

  isCurrentSending(): boolean {
    if (!this.ai.sending()) return false;
    const sendingId = this.ai.sendingConversationId();
    const activeId = this.ai.activeConversation()?.id ?? null;
    return sendingId === null || sendingId === activeId;
  }

  useQuickPrompt(prompt: string): void {
    this.draft = prompt;
    this.send();
  }

  fillExample(example: string): void {
    this.draft = example;
    this.guideOpen = false;
    setTimeout(() => {
      this.autoResizeDraft();
      this.draftInput?.nativeElement.focus();
    }, 60);
  }

  onDraftKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  autoResizeDraft(): void {
    const el = this.draftInput?.nativeElement;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }

  send(): void {
    if (this.ai.sendMessage(this.draft)) {
      this.draft = '';
      setTimeout(() => this.autoResizeDraft(), 0);
    }
  }

  onDelete(event: Event, id: number): void {
    event.stopPropagation();
    this.ai.deleteConversation(id);
  }

  renderMarkdown(raw: string): string {
    const escaped = raw
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

    const lines = escaped.replace(/\r\n?/g, '\n').split('\n');
    const html: string[] = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i].trim();

      if (line === '') {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^([-*_]){3,}$/.test(line)) {
        html.push('<hr />');
        i++;
        continue;
      }

      // Headings
      const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        const tag = headingMatch[1].length <= 2 ? 'h3' : 'h4';
        html.push(`<${tag}>${this.formatInline(headingMatch[2])}</${tag}>`);
        i++;
        continue;
      }

      // Markdown table
      if (line.includes('|') && i + 1 < lines.length && /^\|?[\s:-]+\|[\s|:-]*$/.test(lines[i + 1].trim())) {
        const parseRow = (r: string) =>
          r
            .replace(/^\|/, '')
            .replace(/\|$/, '')
            .split('|')
            .map((c) => c.trim());
        const headers = parseRow(line);
        i += 2; // skip header + separator
        const rows: string[][] = [];
        while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
          rows.push(parseRow(lines[i].trim()));
          i++;
        }
        const ths = headers.map((h) => `<th>${this.formatInline(h)}</th>`).join('');
        const trs = rows
          .map((row) => `<tr>${row.map((cell) => `<td>${this.formatInline(cell)}</td>`).join('')}</tr>`)
          .join('');
        html.push(`<div class="md-table-wrap"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`);
        continue;
      }

      // Blockquote
      if (line.startsWith('&gt;')) {
        const quoteLines: string[] = [];
        while (i < lines.length && lines[i].trim().startsWith('&gt;')) {
          quoteLines.push(lines[i].trim().replace(/^&gt;\s?/, ''));
          i++;
        }
        html.push(`<blockquote>${quoteLines.map((q) => this.formatInline(q)).join('<br />')}</blockquote>`);
        continue;
      }

      // Unordered list (* or -)
      if (/^[-*•]\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*[-*•]\s+/.test(lines[i])) {
          items.push(`<li>${this.formatInline(lines[i].replace(/^\s*[-*•]\s+/, ''))}</li>`);
          i++;
        }
        html.push(`<ul>${items.join('')}</ul>`);
        continue;
      }

      // Ordered list (1. 2. ...)
      if (/^\d+\.\s+/.test(line)) {
        const items: string[] = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${this.formatInline(lines[i].replace(/^\s*\d+\.\s+/, ''))}</li>`);
          i++;
        }
        html.push(`<ol>${items.join('')}</ol>`);
        continue;
      }

      // Paragraph (collect consecutive plain lines)
      const paraLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^(#{1,4})\s+/.test(lines[i].trim()) &&
        !/^\s*[-*•]\s+/.test(lines[i]) &&
        !/^\s*\d+\.\s+/.test(lines[i]) &&
        !lines[i].trim().startsWith('&gt;') &&
        !/^([-*_]){3,}$/.test(lines[i].trim())
      ) {
        paraLines.push(this.formatInline(lines[i].trim()));
        i++;
      }
      html.push(`<p>${paraLines.join('<br />')}</p>`);
    }

    return html.join('');
  }

  private formatInline(text: string): string {
    return text
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>')
      .replace(
        /(https?:\/\/[^\s<)]+)/g,
        '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>',
      );
  }
}
