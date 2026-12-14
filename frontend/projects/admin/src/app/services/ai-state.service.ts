import { inject, Injectable, signal } from '@angular/core';
import { ConfirmationService, MessageService } from 'primeng/api';
import { AdminApiService, AiAction, AiConversation } from 'shared';

@Injectable({ providedIn: 'root' })
export class AiStateService {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(MessageService);
  private readonly confirm = inject(ConfirmationService);

  readonly status = signal<any>(null);
  readonly chatModels = signal<string[]>([]);
  readonly selectedModel = signal<string>('');
  readonly conversations = signal<AiConversation[]>([]);
  readonly activeConversation = signal<AiConversation | null>(null);
  readonly pendingActions = signal<AiAction[]>([]);

  // Persistent background processing state (survives route navigation!)
  readonly sending = signal(false);
  readonly sendingConversationId = signal<number | null>(null);
  readonly pendingPrompt = signal<string | null>(null);

  private initialized = false;

  init(): void {
    this.refreshStatus();
    this.loadPendingActions();
    if (!this.initialized) {
      this.initialized = true;
      this.loadConversations(true);
    } else {
      this.loadConversations(false);
    }
  }

  refreshStatus(): void {
    this.api.getAiStatus().subscribe({
      next: (s) => {
        this.status.set(s);
        const installed = (s?.ollama?.models || []).filter((m: string) => !/embed|minilm|bge|e5/i.test(m));
        this.chatModels.set(installed);
        const active = installed.includes(s?.configured_model)
          ? s.configured_model
          : (installed[0] ?? s?.configured_model ?? '');
        this.selectedModel.set(active);
      },
    });
  }

  switchModel(model: string): void {
    if (!model) return;
    this.selectedModel.set(model);
    this.api.updateSettings({ ollama_model: model }).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: 'AI Model Updated', detail: `Now using ${model}` });
      },
      error: () => {
        this.toast.add({ severity: 'error', summary: 'Error', detail: 'Could not switch Ollama model.' });
      },
    });
  }

  loadConversations(autoSelectFirst = false): void {
    this.api.getAiConversations().subscribe({
      next: (res) => {
        this.conversations.set(res.data);
        if (autoSelectFirst && !this.activeConversation() && res.data.length > 0) {
          this.selectConversation(res.data[0].id);
        }
      },
    });
  }

  loadPendingActions(): void {
    this.api.getPendingAiActions().subscribe({
      next: (res) => this.pendingActions.set(res.data),
    });
  }

  newConversation(): void {
    this.api.createAiConversation().subscribe({
      next: (res) => {
        this.activeConversation.set({ ...res.data, messages: [], actions: [] });
        this.loadConversations(false);
      },
    });
  }

  selectConversation(id: number): void {
    this.api.getAiConversation(id).subscribe({
      next: (res) => this.activeConversation.set(res.data),
    });
  }

  deleteConversation(id: number): void {
    if (this.sending() && this.sendingConversationId() === id) {
      this.toast.add({
        severity: 'warn',
        summary: 'In Progress',
        detail: 'Wait for the AI reply to finish before deleting this conversation.',
      });
      return;
    }

    const title = this.conversations().find((c) => c.id === id)?.title ?? 'this conversation';
    this.confirm.confirm({
      header: 'Delete Conversation',
      message: `Permanently delete "${title}" and its messages?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Delete',
      rejectLabel: 'Cancel',
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-text p-button-secondary',
      accept: () => {
        this.api.deleteAiConversation(id).subscribe({
          next: () => {
            const remaining = this.conversations().filter((c) => c.id !== id);
            this.conversations.set(remaining);

            if (this.activeConversation()?.id === id) {
              if (remaining.length > 0) {
                this.selectConversation(remaining[0].id);
              } else {
                this.activeConversation.set(null);
              }
            }

            this.loadPendingActions();
            this.toast.add({ severity: 'info', summary: 'Deleted', detail: 'Conversation removed.' });
          },
          error: (err) => {
            this.toast.add({
              severity: 'error',
              summary: 'Delete Failed',
              detail: err.error?.message || 'Could not delete conversation.',
            });
          },
        });
      },
    });
  }

  sendMessage(rawText: string): boolean {
    const text = rawText.trim();
    if (!text || this.sending()) return false;

    const dispatchToConv = (convId: number) => {
      this.sending.set(true);
      this.sendingConversationId.set(convId);
      this.pendingPrompt.set(text);

      this.api.sendAiMessage(convId, text).subscribe({
        next: (res) => {
          this.sending.set(false);
          this.sendingConversationId.set(null);
          this.pendingPrompt.set(null);

          if (!this.activeConversation() || this.activeConversation()?.id === convId) {
            this.activeConversation.set(res.conversation);
          }
          this.loadConversations(false);
          this.loadPendingActions();

          const actionCount = res.created_actions?.length ?? 0;
          this.toast.add({
            severity: 'success',
            summary: 'AI Assistant Ready',
            detail:
              actionCount > 0
                ? `Response ready with ${actionCount} action(s) awaiting approval.`
                : `Finished replying in "${res.conversation.title}".`,
          });
        },
        error: (err) => {
          this.sending.set(false);
          this.sendingConversationId.set(null);
          this.pendingPrompt.set(null);
          this.toast.add({
            severity: 'error',
            summary: 'AI Error',
            detail: err.error?.message || 'Unable to reach AI provider. Check your API key or Ollama status.',
          });
        },
      });
    };

    const current = this.activeConversation();
    if (current) {
      dispatchToConv(current.id);
    } else {
      this.sending.set(true);
      this.pendingPrompt.set(text);
      this.api.createAiConversation().subscribe({
        next: (res) => {
          this.activeConversation.set({ ...res.data, messages: [], actions: [] });
          dispatchToConv(res.data.id);
        },
        error: () => {
          this.sending.set(false);
          this.pendingPrompt.set(null);
        },
      });
    }

    return true;
  }

  approveAction(actionId: number): void {
    this.api.approveAiAction(actionId).subscribe({
      next: () => {
        this.toast.add({ severity: 'success', summary: 'Executed', detail: `AI action #${actionId} approved and applied.` });
        this.loadPendingActions();
      },
      error: (err) => this.toast.add({ severity: 'error', summary: 'Execution Failed', detail: err.error?.message || 'Failed.' }),
    });
  }

  rejectAction(actionId: number): void {
    this.api.rejectAiAction(actionId).subscribe({
      next: () => {
        this.toast.add({ severity: 'info', summary: 'Rejected', detail: `AI action #${actionId} dismissed.` });
        this.loadPendingActions();
      },
    });
  }
}
