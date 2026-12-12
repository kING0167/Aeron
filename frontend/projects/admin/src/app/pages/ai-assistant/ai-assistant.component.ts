import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { AiStateService } from '../../services/ai-state.service';

@Component({
  selector: 'app-ai-assistant',
  imports: [DatePipe, JsonPipe, FormsModule, ButtonModule, InputTextModule, SelectModule, TagModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Private AI Business Assistant</h1>
        <p>Local Ollama tool-calling assistant. Runs in the background while you browse other tabs; write actions require your approval.</p>
      </div>
      <div class="head-right">
        @if (ai.status(); as st) {
          <span class="ollama-pill" [class.online]="st.ollama.online">
            <span class="dot"></span>
            {{ st.ollama.online ? 'OLLAMA ONLINE' : 'OLLAMA OFFLINE' }}
          </span>
          @if (ai.chatModels().length > 0) {
            <p-select
              [options]="ai.chatModels()"
              [ngModel]="ai.selectedModel()"
              (onChange)="ai.switchModel($event.value)"
              placeholder="Select model"
              styleClass="model-select"
              ariaLabel="Select Ollama model"
            />
          }
        }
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
            @if (m.role === 'user' || m.role === 'assistant') {
              <div class="bubble" [class.user]="m.role === 'user'" [class.assistant]="m.role === 'assistant'">
                <div class="bubble-role">{{ m.role === 'user' ? 'Owner' : 'AI Assistant' }}</div>
                <div class="bubble-text">{{ m.content || (m.tool_calls ? 'Querying live Laravel endpoints...' : '') }}</div>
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
                  Ask for live flavor stock counts, low-stock alerts, daily/monthly sales &amp; gross profit,
                  or ask me to draft a stock adjustment, purchase order, price change, or opted-in SMS notice.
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
          <input
            pInputText
            [(ngModel)]="draft"
            name="draft"
            placeholder="Ask about stock, sales, profit, or propose an action..."
            fluid
            [disabled]="ai.sending()"
          />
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

    .chat-input { display: flex; gap: 0.5rem; padding-top: 0.5rem; border-top: 1px solid var(--surface-border); }

    .actions-stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .action-card { border: 1px solid #fcd34d; background: #fffbeb; border-radius: 10px; padding: 0.8rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .action-top { display: flex; justify-content: space-between; align-items: center; }
    .action-summary { font-size: 0.86rem; color: #0f172a; }
    .payload-box { margin: 0; font-size: 0.72rem; background: #ffffff; padding: 0.5rem; border-radius: 6px; border: 1px solid #e2e8f0; overflow-x: auto; }
    .action-btns { display: flex; gap: 0.45rem; }
    .empty-approvals { text-align: center; padding: 1.5rem 0.5rem; color: var(--text-secondary); font-size: 0.82rem; i { font-size: 1.4rem; color: #94a3b8; margin-bottom: 0.4rem; } p { margin: 0; } }
    .muted { font-size: 0.78rem; color: var(--text-secondary); }
  `,
})
export class AiAssistantComponent implements OnInit {
  readonly ai = inject(AiStateService);

  draft = '';
  readonly quickPrompts = [
    'Which items are low on stock?',
    'Show daily sales and gross profit',
    'What are our best sellers?',
    'List recent online orders',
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

  send(): void {
    if (this.ai.sendMessage(this.draft)) {
      this.draft = '';
    }
  }

  onDelete(event: Event, id: number): void {
    event.stopPropagation();
    this.ai.deleteConversation(id);
  }
}
