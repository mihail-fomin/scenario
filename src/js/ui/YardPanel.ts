import { FOOTBALL_SPOT } from '../data/yard.js';
import type { StorySpot } from '../data/yard.js';
import { AIM_RANGE, FOOTBALL_ATTEMPTS, SCORING_HALF_WIDTH } from '../systems/FootballRound.js';
import type { FootballRound } from '../systems/FootballRound.js';

interface YardActions {
  listen(id: string): void;
  shoot(): void;
  replay(): void;
  close(): void;
}

export class YardPanel {
  private readonly root = document.createElement('section');
  private readonly heading = document.createElement('h2');
  private readonly body = document.createElement('div');
  private footballUI?: { indicator: HTMLElement; status: HTMLElement; button: HTMLButtonElement };

  constructor(private actions: YardActions) {
    this.root.id = 'yard-panel';
    this.root.hidden = true;
    this.root.setAttribute('aria-labelledby', 'yard-heading');
    this.root.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.actions.close();
      }
    });
    this.heading.id = 'yard-heading';
    this.heading.tabIndex = -1;
    const header = document.createElement('div');
    header.className = 'yard-header';
    const close = this.button('Закрыть', () => this.actions.close());
    close.className = 'yard-close';
    header.append(this.heading, close);
    this.root.append(header, this.body);
    document.getElementById('ui')?.append(this.root);
  }

  public showStory(spot: StorySpot, title: string): void {
    this.open(spot.label);
    this.body.append(this.text(spot.clue));
    const storyLabel = document.createElement('strong');
    storyLabel.textContent = title;
    this.body.append(storyLabel);
    this.body.append(this.button('Слушать', () => this.actions.listen(spot.dialogueId), true));
    this.heading.focus();
  }

  public showFootball(): void {
    this.open(FOOTBALL_SPOT.label);
    const track = document.createElement('div');
    track.className = 'yard-aim';
    track.setAttribute('aria-hidden', 'true');
    const goal = document.createElement('div');
    goal.className = 'yard-aim-goal';
    goal.style.width = `${100 * SCORING_HALF_WIDTH / AIM_RANGE}%`;
    const indicator = document.createElement('div');
    indicator.className = 'yard-aim-indicator';
    track.append(goal, indicator);
    const status = document.createElement('div');
    status.className = 'yard-score';
    status.setAttribute('role', 'status');
    const button = this.button('Удар', () => {
      if (button.dataset.replay === 'true') this.actions.replay();
      else this.actions.shoot();
    }, true);
    this.body.append(this.text('Нажмите «Удар», когда прицел окажется между стойками.'), track, status, button);
    this.footballUI = { indicator, status, button };
    this.heading.focus();
  }

  public updateFootball(round: FootballRound): void {
    const ui = this.footballUI;
    if (!ui) return;
    if (round.phase === 'aim') ui.indicator.style.left = `${50 + 50 * round.aim}%`;
    const score = `Попытки ${round.attempts}/${FOOTBALL_ATTEMPTS} · Голы ${round.goals}`;
    const result = round.result === 'goal' ? 'Гол! ' : 'Промах. ';
    let status = score;
    if (round.phase === 'complete') status = `Итог · ${score}`;
    else if (round.result) status = `${result}${score}`;
    if (ui.status.textContent !== status) ui.status.textContent = status;

    const complete = round.phase === 'complete';
    const label = complete ? 'Сыграть ещё' : 'Удар';
    if (ui.button.textContent !== label) ui.button.textContent = label;
    const replay = String(complete);
    if (ui.button.dataset.replay !== replay) ui.button.dataset.replay = replay;
    const disabled = String(!complete && round.phase !== 'aim');
    if (ui.button.getAttribute('aria-disabled') !== disabled) ui.button.setAttribute('aria-disabled', disabled);
  }

  public hide(): void {
    this.root.hidden = true;
    this.footballUI = undefined;
  }

  public dispose(): void {
    this.root.remove();
  }

  private open(title: string): void {
    this.footballUI = undefined;
    this.heading.textContent = title;
    this.body.replaceChildren();
    this.root.hidden = false;
  }

  private button(label: string, action: () => void, primary = false): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (primary) button.className = 'yard-primary';
    button.onclick = () => {
      if (button.getAttribute('aria-disabled') !== 'true') action();
    };
    return button;
  }

  private text(value: string): HTMLElement {
    const node = document.createElement('p');
    node.textContent = value;
    return node;
  }
}
