import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { AdminApiService, AiAction, AiConversation } from 'shared';

@Component({
  selector: 'app-ai-assistant',
  imports: [DatePipe, JsonPipe, FormsModule, ButtonModule, InputTextModule, SelectModule, TagModule],
  template: `
    <div class="page-head">
      <div>
        <h1>Private AI Business Assistant</h1>
        <p>Local Ollama tool-calling assistant. Sensitive actions always queue here for your explicit approval.</p>
      </div>
      <div class="head-right">
        @if (status(); as st) {
          <span class="ollama-pill" [class.online]="st.ollama.online">
            <span class="dot"></span>
            {{ st.ollama.online ? 'OLLAMA ONLINE' : 'OLLAMA OFFLINE' }}
          </span>
          @if (chatModels().length > 0) {
            <p-select
              [options]="chatModels()"
              [(ngModel)]="selectedModel"
              (onChange)="switchModel($event.value)"
              placeholder="Select model"
              styleClass="model-select"
              ariaLabel="Select Ollama model"
            />
          }
        }
        <p-button label="New Chat" icon="pi pi-plus" size="small" (onClick)="newConversation()" />
      </div>
    </div>

    <div class="ai-layout">
      <!-- Conversations Rail -->
      <aside class="ops-panel conv-rail">
        <div class="rail-title">Conversations</div>
        <div class="conv-list">
          @for (c of conversations(); track c.id) {
            <button
              type="button"
              class="conv-item"
              [class.active]="activeConversation()?.id === c.id"
              (click)="selectConversation(c.id)"
            >
              <strong>{{ c.title }}</strong>
              <span class="muted">{{ c.updated_at | date: 'short' }}</span>
            </button>
          } @empty {
            <p class="muted">Start a new chat to query stock, sales, or prepare business actions.</p>
          }
        </div>
      </aside>

      <!-- Main Chat Canvas -->
      <section class="ops-panel chat-panel">
        <div class="chat-top">
          <strong>{{ activeConversation()?.title || 'Business Assistant' }}</strong>
          <div class="quick-prompts">
            @for (q of quickPrompts; track q) {
              <button type="button" class="prompt-chip" (click)="useQuickPrompt(q)">{{ q }}</button>
            }
          </div>
        </div>

        <div class="chat-feed">
          @for (m of activeConversation()?.messages || []; track m.id) {
            @if (m.role === 'user' || m.role === 'assistant') {
              <div class="bubble" [class.user]="m.role === 'user'" [class.assistant]="m.role === 'assistant'">
                <div class="bubble-role">{{ m.role === 'user' ? 'Owner' : 'AI Assistant' }}</div>
                <div class="bubble-text">{{ m.content || (m.tool_calls ? 'Querying live Laravel endpoints...' : '') }}</div>
              </div>
            } @else if (m.role === 'tool') {
              <div class="tool-badge">
                <i class="pi pi-wrench"></i>
                <span>Tool executed:</span>
                <code>{{ m.tool_name }}</code>
              </div>
            }
          } @empty {
            <div class="empty-chat">
              <div class="ai-emblem"><i class="pi pi-sparkles"></i></div>
              <h3>Ready to Help Run Your Shop</h3>
              <p>
                Ask for live flavor stock counts, low-stock alerts, daily/monthly sales &amp; gross profit,
                or ask me to draft a stock adjustment, purchase order, price change, or opted-in SMS notice.
              </p>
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
            [disabled]="sending()"
          />
          <p-button type="submit" label="Send" icon="pi pi-send" [loading]="sending()" [disabled]="!draft.trim() || sending()" />
        </form>
      </section>

      <!-- Pending Approvals Rail -->
      <aside class="ops-panel approval-rail">
        <div class="rail-head">
          <span class="rail-title">Pending Approvals</span>
          <span class="count-pill mono">{{ pendingActions().length }}</span>
        </div>

        <div class="actions-stack">
          @for (a of pendingActions(); track a.id) {
            <div class="action-card">
              <div class="action-top">
                <p-tag [value]="a.tool_name" severity="warn" />
                <span class="muted mono">#{{ a.id }}</span>
              </div>
              <div class="action-summary"><strong>{{ a.summary }}</strong></div>
              <pre class="payload-box mono">{{ a.payload | json }}</pre>
              <div class="action-btns">
                <p-button label="Approve" icon="pi pi-check" size="small" severity="success" (onClick)="approve(a.id)" />
                <p-button label="Reject" icon="pi pi-times" size="small" severity="danger" [outlined]="true" (onClick)="reject(a.id)" />
              </div>
            </div>
          } @empty {
            <div class="empty-approvals">
              <i class="pi pi-shield"></i>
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

    .ai-layout { display: grid; grid-template-columns: 235px minmax(0, 1fr) 315px; gap: 1rem; align-items: start; }
    @media (max-width: 1120px) { .ai-layout { grid-template-columns: minmax(0, 1fr); } }
    .ops-panel { min-width: 0; max-width: 100%; }

    .rail-title { font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-secondary); margin-bottom: 0.75rem; }
    .rail-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.75rem; .rail-title { margin-bottom: 0; } }
    .count-pill { padding: 0.12rem 0.5rem; border-radius: 999px; background: #fffbeb; border: 1px solid #fde68a; color: #92400e; font-size: 0.76rem; font-weight: 700; }

    .conv-list { display: flex; flex-direction: column; gap: 0.4rem; }
    .conv-item {
      text-align: left; padding: 0.65rem 0.75rem; border: 1px solid var(--surface-border); border-radius: 9px;
      background: #ffffff; display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.85rem;
      transition: border-color 150ms ease, background 150ms ease;
      &:hover { border-color: #93c5fd; }
      &.active { border-color: #1e40af; background: #eff6ff; color: #1e3a8a; }
    }

    .chat-panel { display: flex; flex-direction: column; gap: 0.85rem; }
    .chat-top { padding-bottom: 0.75rem; border-bottom: 1px solid var(--surface-border); display: flex; flex-direction: column; gap: 0.6rem; }
    .quick-prompts { display: flex; gap: 0.4rem; flex-wrap: wrap; }
    .prompt-chip {
      padding: 0.32rem 0.7rem; border-radius: 999px; border: 1px solid var(--surface-border);
      background: #f8fafc; color: #334155; font-size: 0.78rem; font-weight: 500;
      transition: border-color 150ms ease, background 150ms ease;
      &:hover { border-color: #3b82f6; background: #eff6ff; color: #1e40af; }
    }

    .chat-feed { min-height: 390px; max-height: 58vh; overflow-y: auto; display: flex; flex-direction: column; gap: 0.65rem; padding: 0.25rem 0; }
    .bubble {
      padding: 0.75rem 1rem; border-radius: 12px; max-width: 86%;
      &.user { align-self: flex-end; background: #1e40af; color: #ffffff; }
      &.assistant { align-self: flex-start; background: #f8fafc; border: 1px solid var(--surface-border); color: var(--text-primary); }
    }
    .bubble-role { font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.06em; opacity: 0.7; margin-bottom: 0.25rem; font-weight: 700; }
    .bubble-text { white-space: pre-wrap; font-size: 0.88rem; line-height: 1.5; }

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
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly status = signal<any>(null);
  readonly chatModels = signal<string[]>([]);
  readonly conversations = signal<AiConversation[]>([]);
  readonly activeConversation = signal<AiConversation | null>(null);
  readonly pendingActions = signal<AiAction[]>([]);
  readonly sending = signal(false);

  selectedModel = '';
  draft = '';
  readonly quickPrompts = [
    'Which items are low on stock?',
    'Show daily sales and gross profit',
    'What are our best sellers?',
    'List recent online orders',
  ];

  ngOnInit(): void {
    this.api.getAiStatus().subscribe((s) => {
      this.status.set(s);
      const installed = (s?.ollama?.models || []).filter((m: string) => !/embed|minilm|bge|e5/i.test(m));
      this.chatModels.set(installed);
      this.selectedModel = installed.includes(s?.configured_model)
        ? s.configured_model
        : (installed[0] ?? s?.configured_model ?? '');
    });
    this.loadConversations();
    this.loadPendingActions();
  }

  switchModel(model: string): void {
    if (!model) return;
    this.api.updateSettings({ ollama_model: model }).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: 'AI Model Updated', detail: `Now using ${model}` });
      },
      error: () => {
        this.toast.add({ severity: 'error', summary: 'Error', detail: 'Could not switch Ollama model.' });
      },
    });
  }

  loadConversations(): void {
    this.api.getAiConversations().subscribe((res) => {
      this.conversations.set(res.data);
      if (!this.activeConversation() && res.data.length > 0) {
        this.selectConversation(res.data[0].id);
      }
    });
  }

  loadPendingActions(): void {
    this.api.getPendingAiActions().subscribe((res) => this.pendingActions.set(res.data));
  }

  newConversation(): void {
    this.api.createAiConversation().subscribe((res) => {
      this.activeConversation.set({ ...res.data, messages: [], actions: [] });
      this.loadConversations();
    });
  }

  selectConversation(id: number): void {
    this.api.getAiConversation(id).subscribe((res) => this.activeConversation.set(res.data));
  }

  useQuickPrompt(prompt: string): void {
    this.draft = prompt;
    this.send();
  }

  send(): void {
    const text = this.draft.trim();
    if (!text || this.sending()) return;

    const ensureConvAndSend = (convId: number) => {
      this.sending.set(true);
      this.draft = '';
      this.api.sendAiMessage(convId, text).subscribe({
        next: (res) => {
          this.sending.set(false);
          this.activeConversation.set(res.conversation);
          this.loadConversations();
          this.loadPendingActions();
        },
        error: (err) => {
          this.sending.set(false);
          this.toast.add({
            severity: 'error',
            summary: 'AI Error',
            detail: err.error?.message || 'Ensure Ollama is running with your configured model.',
          });
        },
      });
    };

    const current = this.activeConversation();
    if (current) {
      ensureConvAndSend(current.id);
    } else {
      this.api.createAiConversation().subscribe((res) => {
        this.activeConversation.set(res.data);
        ensureConvAndSend(res.data.id);
      });
    }
  }

  approve(actionId: number): void {
    this.api.approveAiAction(actionId).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: 'Executed', detail: `AI action #${actionId} approved and applied.` });
        this.loadPendingActions();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Execution Failed', detail: err.error?.message || 'Failed.' }),
    });
  }

  reject(actionId: number): void {
    this.api.rejectAiAction(actionId).subscribe(() => {
      this.toast.add({ severity: 'info', summary: 'Rejected', detail: `AI action #${actionId} dismissed.` });
      this.loadPendingActions();
    });
  }
}
