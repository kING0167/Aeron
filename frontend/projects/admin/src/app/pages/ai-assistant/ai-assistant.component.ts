import { DatePipe, JsonPipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CardModule } from 'primeng/card';
import { InputTextModule } from 'primeng/inputtext';
import { TagModule } from 'primeng/tag';
import { AdminApiService, AiAction, AiConversation } from 'shared';

@Component({
  selector: 'app-ai-assistant',
  imports: [DatePipe, JsonPipe, FormsModule, CardModule, ButtonModule, InputTextModule, TagModule],
  template: `
    <div class="page-header">
      <div>
        <h2>Private AI Business Assistant</h2>
        <p>Local Ollama + Qwen tool-calling assistant. Sensitive actions always wait for your approval.</p>
      </div>
      <div class="status-pill">
        @if (status(); as st) {
          <p-tag
            [value]="st.ollama.online ? 'OLLAMA ONLINE · ' + st.configured_model : 'OLLAMA OFFLINE'"
            [severity]="st.ollama.online ? 'success' : 'warn'"
          />
        }
        <p-button label="New Chat" icon="pi pi-plus" size="small" (onClick)="newConversation()" />
      </div>
    </div>

    <div class="ai-layout">
      <!-- Conversations -->
      <p-card header="Conversations">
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
            <p class="muted">Click "New Chat" to start talking with your AI assistant.</p>
          }
        </div>
      </p-card>

      <!-- Chat Feed -->
      <p-card [header]="activeConversation()?.title || 'Chat'">
        <div class="quick-prompts">
          @for (q of quickPrompts; track q) {
            <p-button [label]="q" size="small" severity="secondary" [outlined]="true" (onClick)="useQuickPrompt(q)" />
          }
        </div>

        <div class="chat-feed">
          @for (m of activeConversation()?.messages || []; track m.id) {
            @if (m.role === 'user' || m.role === 'assistant') {
              <div class="bubble" [class.user]="m.role === 'user'" [class.assistant]="m.role === 'assistant'">
                <div class="bubble-role">{{ m.role === 'user' ? 'You' : 'AI Assistant' }}</div>
                <div class="bubble-text">{{ m.content || (m.tool_calls ? 'Calling business tools...' : '') }}</div>
              </div>
            } @else if (m.role === 'tool') {
              <div class="tool-badge">
                <i class="pi pi-wrench"></i> Tool executed: <code>{{ m.tool_name }}</code>
              </div>
            }
          } @empty {
            <p class="muted" style="text-align: center; padding: 2rem 0">
              Ask about live stock levels, low-stock alerts, daily/monthly sales & gross profit, or ask the AI to prepare a stock adjustment, price update, purchase, or SMS draft.
            </p>
          }
        </div>

        <form (ngSubmit)="send()" class="chat-input">
          <input pInputText [(ngModel)]="draft" name="draft" placeholder="Ask your business assistant..." fluid [disabled]="sending()" />
          <p-button type="submit" label="Send" icon="pi pi-send" [loading]="sending()" [disabled]="!draft.trim() || sending()" />
        </form>
      </p-card>

      <!-- Pending Approval Queue -->
      <p-card header="Pending Approvals">
        <div class="actions-stack">
          @for (a of pendingActions(); track a.id) {
            <div class="action-card">
              <div class="action-top">
                <p-tag [value]="a.tool_name" severity="warn" />
                <span class="muted">#{{ a.id }}</span>
              </div>
              <div class="action-summary"><strong>{{ a.summary }}</strong></div>
              <pre class="payload-box">{{ a.payload | json }}</pre>
              <div class="action-btns">
                <p-button label="Approve & Run" icon="pi pi-check" size="small" severity="success" (onClick)="approve(a.id)" />
                <p-button label="Reject" icon="pi pi-times" size="small" severity="danger" [outlined]="true" (onClick)="reject(a.id)" />
              </div>
            </div>
          } @empty {
            <p class="muted">No pending actions awaiting approval.</p>
          }
        </div>
      </p-card>
    </div>
  `,
  styles: `
    .page-header { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.25rem; h2 { margin: 0; } p { margin: 0.25rem 0 0; color: var(--text-secondary); font-size: 0.9rem; } }
    .status-pill { display: flex; gap: 0.6rem; align-items: center; }
    .ai-layout { display: grid; grid-template-columns: 230px 1fr 310px; gap: 1rem; align-items: start; }
    @media (max-width: 1100px) { .ai-layout { grid-template-columns: 1fr; } }
    .conv-list { display: flex; flex-direction: column; gap: 0.4rem; }
    .conv-item { text-align: left; padding: 0.6rem; border: 1px solid #e2e8f0; border-radius: 8px; background: #fff; cursor: pointer; display: flex; flex-direction: column; gap: 0.2rem; &.active { border-color: #10b981; background: #ecfdf5; } }
    .quick-prompts { display: flex; gap: 0.4rem; flex-wrap: wrap; margin-bottom: 0.85rem; }
    .chat-feed { min-height: 360px; max-height: 55vh; overflow-y: auto; display: flex; flex-direction: column; gap: 0.65rem; padding: 0.5rem 0; margin-bottom: 0.85rem; }
    .bubble { padding: 0.7rem 0.9rem; border-radius: 10px; max-width: 88%; &.user { align-self: flex-end; background: #0f172a; color: #f8fafc; } &.assistant { align-self: flex-start; background: #f1f5f9; color: #0f172a; } }
    .bubble-role { font-size: 0.72rem; opacity: 0.7; margin-bottom: 0.2rem; font-weight: 600; }
    .bubble-text { white-space: pre-wrap; font-size: 0.9rem; line-height: 1.45; }
    .tool-badge { font-size: 0.78rem; color: #475569; align-self: flex-start; padding: 0.2rem 0.5rem; background: #e2e8f0; border-radius: 6px; }
    .chat-input { display: flex; gap: 0.5rem; }
    .actions-stack { display: flex; flex-direction: column; gap: 0.75rem; }
    .action-card { border: 1px solid #fde68a; background: #fffbeb; border-radius: 8px; padding: 0.75rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .action-top { display: flex; justify-content: space-between; align-items: center; }
    .action-summary { font-size: 0.9rem; }
    .payload-box { margin: 0; font-size: 0.75rem; background: #fff; padding: 0.5rem; border-radius: 6px; border: 1px solid #e2e8f0; overflow-x: auto; }
    .action-btns { display: flex; gap: 0.5rem; }
    .muted { font-size: 0.8rem; color: var(--text-secondary); }
  `,
})
export class AiAssistantComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);

  readonly status = signal<any>(null);
  readonly conversations = signal<AiConversation[]>([]);
  readonly activeConversation = signal<AiConversation | null>(null);
  readonly pendingActions = signal<AiAction[]>([]);
  readonly sending = signal(false);

  draft = '';
  readonly quickPrompts = [
    'Which items are low on stock?',
    'Show daily sales and gross profit',
    'What are our best sellers?',
    'List recent online orders',
  ];

  ngOnInit(): void {
    this.api.getAiStatus().subscribe((s) => this.status.set(s));
    this.loadConversations();
    this.loadPendingActions();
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
            detail: err.error?.message || 'Ensure Ollama is running (ollama serve) with your configured Qwen model pulled.',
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
