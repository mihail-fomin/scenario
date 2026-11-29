import { UIManagerInterface, UIElements, UICallbacks, DialogueSet } from '@/types/index';

export class UIManager implements UIManagerInterface {
  private elements: UIElements;
  private callbacks: UICallbacks = {};
  
  constructor() {
    this.elements = {
      subtitles: document.getElementById('subtitles') as HTMLElement,
      dialogueSelector: document.getElementById('dialogue-selector') as HTMLElement,
      dialogueInfo: document.getElementById('dialogue-info') as HTMLElement,
      burgerMenu: document.getElementById('burger-menu') as HTMLButtonElement
    };
    
    this.elements.burgerMenu?.addEventListener('click', () => {
      this.setMenuOpen(!this.elements.dialogueSelector?.classList.contains('menu-open'));
    });
  }

  private setMenuOpen(open: boolean): void {
    this.elements.dialogueSelector?.classList.toggle('menu-open', open);
    this.elements.burgerMenu?.classList.toggle('active', open);
    this.elements.burgerMenu?.setAttribute('aria-expanded', String(open));
  }
  
  public setCallbacks(callbacks: UICallbacks): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }
  
  public showSubtitles(text: string, speakerName?: string): void {
    if (speakerName) {
      this.elements.subtitles.innerHTML = `<div class="speaker-name">${speakerName}</div><div class="dialogue-text">${text}</div>`;
    } else {
      this.elements.subtitles.textContent = text;
    }
    this.elements.subtitles.classList.add('show');
  }
  
  public hideSubtitles(): void {
    this.elements.subtitles.classList.remove('show');
  }
  
  public showError(message: string): void {
    console.error('UI Error:', message);
  }

  public updateDialogueSelector(dialogueSets: DialogueSet[], currentId: string): void {
    const { dialogueSelector, burgerMenu } = this.elements;
    if (!dialogueSelector) {
      console.warn('Элемент dialogue-selector не найден в DOM');
      return;
    }

    const cards = dialogueSets.map(dialogueSet => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'dialogue-card';
      card.dataset.dialogueId = dialogueSet.id;
      const title = document.createElement('span');
      title.className = 'dialogue-card-title';
      title.textContent = dialogueSet.title;
      const description = document.createElement('span');
      description.className = 'dialogue-card-description';
      description.textContent = dialogueSet.description;
      card.append(title, description);
      card.addEventListener('click', () => {
        this.callbacks.onDialogueStart?.(dialogueSet.id);
        if (dialogueSelector.classList.contains('menu-open')) {
          this.setMenuOpen(false);
          burgerMenu?.focus();
        }
      });
      return card;
    });
    dialogueSelector.replaceChildren(...cards);
    this.setActiveDialogueCard(currentId);
  }

  public setDialogueInfo(title: string, description: string): void {
    if (this.elements.dialogueInfo) {
      this.elements.dialogueInfo.innerHTML = `
        <div class="dialogue-title">${title}</div>
        <div class="dialogue-description">${description}</div>
      `;
    }
  }

  public setActiveDialogueCard(dialogueId: string): void {
    this.elements.dialogueSelector?.querySelectorAll<HTMLButtonElement>('.dialogue-card').forEach(card => {
      const active = card.dataset.dialogueId === dialogueId;
      card.classList.toggle('active', active);
      if (active) card.setAttribute('aria-current', 'true');
      else card.removeAttribute('aria-current');
    });
  }
}
