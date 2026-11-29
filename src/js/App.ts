import { Vector3 } from 'three';
import { Character } from './classes/Character.js';
import { DialogueSystem } from './systems/DialogueSystem.js';
import { DialogueSetManager } from './systems/DialogueSetManager.js';
import { TextToSpeech } from './systems/TextToSpeech.js';
import { SceneManager } from './systems/SceneManager.js';
import { UIManager } from './ui/UIManager.js';
import { CHARACTER_DATA } from './utils/constants.js';
import { ALL_DIALOGUE_SETS } from './data/index.js';
import { isAssetDebugMode } from './utils/assetDebug.js';
import { StageManager } from './systems/StageManager.js';
import { CameraDirector } from './systems/CameraDirector.js';
import { AmbientAudio } from './systems/AmbientAudio.js';
import { TimeControl } from './ui/TimeControl.js';
import { YardPanel } from './ui/YardPanel.js';
import { LOCATIONS, getLocationForDialogue } from './data/stages.js';
import { FOOTBALL_SPOT, STORY_SPOTS } from './data/yard.js';
import { detectEmotion, reactionTo } from './utils/emotion.js';
import { DialoguePlayback } from './systems/DialoguePlayback.js';
import { BALL_START, FootballRound, GOAL_X } from './systems/FootballRound.js';
import type { Interactive } from './systems/SceneInteraction.js';
import type { Object3D } from 'three';

import { Dialogue, CharacterInterface, DialogueSystemInterface, TTSInterface, SceneManagerInterface, UIManagerInterface, DialogueSetManagerInterface } from '@/types/index';

export class App {
  private sceneManager: SceneManager;
  private uiManager: UIManagerInterface;
  private tts: TTSInterface;
  private dialogueSetManager: DialogueSetManagerInterface;
  private characters: CharacterInterface[] = [];
  private dialogueSystem: DialogueSystemInterface | null = null;
  private isRunning: boolean = false;
  private lastTime: number = 0;
  private assetDebugMode: boolean = false;
  private stage: StageManager | null = null;
  private director: CameraDirector | null = null;
  private audio = new AmbientAudio();
  private timeControl: TimeControl | null = null;
  private readonly playback = new DialoguePlayback();
  private storyInProgress = false;
  private speechAvailable = true;
  private cancelStoryTime?: () => void;
  private yard: YardPanel | null = null;
  private football: FootballRound | null = null;
  private readonly eventPosition = new Vector3();

  constructor() {
    this.assetDebugMode = isAssetDebugMode();
    this.sceneManager = new SceneManager(position => this.audio.playCue('creak', position));
    this.uiManager = new UIManager();
    this.tts = new TextToSpeech();
    this.dialogueSetManager = new DialogueSetManager();
    
    this.init();
  }
  
  private init(): void {
    if (this.assetDebugMode) {
      this.hideDialogueUI();
      this.setupEventListeners();
      this.start();
      return;
    }

    this.createCharacters();
    this.setupStageAndCamera();
    this.setupDialogueSets();
    this.setupDialogueSystem();
    this.setupUI();
    this.setupEventListeners();
    this.start();
  }

  private hideDialogueUI(): void {
    const ui = document.getElementById('ui');
    if (ui) {
      ui.style.display = 'none';
    }
  }
  
  private createCharacters(): void {
    CHARACTER_DATA.forEach(data => {
      const character = new Character(data, this.sceneManager.getScene(), this.sceneManager.getCamera());
      this.characters.push(character);
      this.sceneManager.addCharacter(character);
    });
  }

  private setupStageAndCamera(): void {
    this.stage = new StageManager(this.characters);
    void this.stage.goTo(LOCATIONS.yard, true);
    this.director = new CameraDirector(this.sceneManager.getCameraController(), this.characters, this.stage);
    this.timeControl = new TimeControl(this.sceneManager.getTimeOfDay(), this.audio);
  }

  private setupDialogueSets(): void {
    ALL_DIALOGUE_SETS.forEach(set => this.dialogueSetManager.addDialogueSet(set));

    // Устанавливаем первый набор как текущий
    this.dialogueSetManager.setCurrentDialogueSet(ALL_DIALOGUE_SETS[0].id);
  }
  
  private setupDialogueSystem(): void {
    this.dialogueSystem = new DialogueSystem(this.characters, (dialogue: Dialogue, character: CharacterInterface) => {
      this.onDialogueChange(dialogue, character);
    });

    // Устанавливаем текущий набор диалогов
    const currentDialogueSet = this.dialogueSetManager.getCurrentDialogueSet();
    if (currentDialogueSet && this.dialogueSystem) {
      this.dialogueSystem.setDialogueSet(currentDialogueSet);
    }
  }
  
  private setupUI(): void {
    this.uiManager.setCallbacks({
      onDialogueSetChange: (dialogueSetId: string) => this.changeDialogueSet(dialogueSetId),
      onDialogueStart: (dialogueSetId: string) => this.startStory(dialogueSetId)
    });

    // Инициализируем селектор диалогов
    const dialogueSets = this.dialogueSetManager.getAllDialogueSets();
    const currentDialogueSet = this.dialogueSetManager.getCurrentDialogueSet();
    this.uiManager.updateDialogueSelector(dialogueSets, currentDialogueSet?.id || '');
    
    if (currentDialogueSet) {
      this.uiManager.setDialogueInfo(currentDialogueSet.title, currentDialogueSet.description);
    }

    this.yard = new YardPanel({
      listen: id => { void this.startStory(id); },
      shoot: () => this.shoot(),
      replay: () => this.startFootball(),
      close: () => this.closeYard()
    });
    this.sceneManager.getInteraction()?.setOnActivate((info, object) => this.onSceneAction(info, object));
  }

  private onSceneAction(info: Interactive, object: Object3D): boolean {
    if (info.kind === 'football') {
      if (!this.football) this.startFootball();
      return true;
    }
    if (info.kind === 'story') {
      if (info.id) this.explore(info.id);
      return true;
    }
    if (info.id?.startsWith('bicycle-')) {
      const position = object.getWorldPosition(this.eventPosition);
      this.audio.playCue('bell', position);
      this.sceneManager.reactToYardEvent('bell', position);
    }
    return false;
  }

  private explore(id: string): void {
    if (this.storyInProgress) return;
    const spot = STORY_SPOTS.find(candidate => candidate.id === id);
    const story = spot && ALL_DIALOGUE_SETS.find(candidate => candidate.id === spot.dialogueId);
    if (!spot || !story) return;
    this.closeYard();
    this.director?.inspect(spot);
    this.yard?.showStory(spot, story.title);
  }

  private startFootball(): void {
    if (this.storyInProgress) this.stopStory();
    this.football = new FootballRound();
    this.sceneManager.getDecor()?.resetFootball();
    this.director?.inspect(FOOTBALL_SPOT);
    this.yard?.showFootball();
    this.yard?.updateFootball(this.football);
  }

  private closeYard(): void {
    if (this.football) this.sceneManager.getDecor()?.resetFootball();
    this.football = null;
    this.yard?.hide();
    this.director?.inspect(null);
  }

  private shoot(): void {
    if (this.football?.shoot()) {
      this.sceneManager.reactToYardEvent('shot', this.eventPosition.set(BALL_START.x, BALL_START.y, BALL_START.z));
    }
  }

  private updateFootball(dt: number): void {
    if (!this.football) return;
    const result = this.football.update(dt);
    const decor = this.sceneManager.getDecor();
    decor?.setFootballBall(this.football.ball);
    if (result === 'goal') {
      decor?.flashGoal();
      this.audio.playCue('goal', { x: GOAL_X, y: 0.8, z: BALL_START.z });
    }
    this.yard?.updateFootball(this.football);
  }
  
  private setupEventListeners(): void {
    window.addEventListener('resize', () => {
      this.sceneManager.onWindowResize();
    });
  }
  
  private onDialogueChange(dialogue: Dialogue, character: CharacterInterface): void {
    const run = this.playback.current;
    // Обновление UI
    this.uiManager.showSubtitles(dialogue.text, character.name);

    // Настроение реплики: лицо говорящего, реакции слушателей, выбор плана камерой
    const emotion = detectEmotion(dialogue.text);
    const listeners = this.characters.filter(c => c !== character);
    character.setEmotion(emotion, Math.max(1.5, dialogue.text.length * 0.07));
    character.lookAtCharacter(listeners[Math.floor(Math.random() * listeners.length)] ?? null);
    listeners.forEach(l => {
      l.lookAtCharacter(character);
      const reaction = reactionTo(emotion);
      if (reaction !== 'neutral') {
        // слушатели реагируют с небольшой задержкой, а не все разом
        this.playback.after(run, 400 + Math.random() * 900, () => l.setEmotion(reaction, 1.6 + Math.random()));
      }
    });
    this.director?.onLine(character, dialogue.text, emotion);
    
    const readingTime = Math.max(1700, dialogue.text.length * 66);
    const shownAt = performance.now();
    let finished = false;
    let cancelTimer = () => {};
    const advance = () => {
      if (finished || run !== this.playback.current) return;
      finished = true;
      cancelTimer();
      this.director?.onLineEnd();
      this.playback.after(run, 200, () => this.nextDialogue());
    };
    if (!this.speechAvailable || !this.tts.getIsSupported()) {
      this.playback.after(run, readingTime, advance);
      return;
    }

    cancelTimer = this.playback.after(run, Math.max(8500, readingTime * 2.6), advance);
    this.tts.speak(dialogue.text, undefined, advance, () => {
      if (finished || run !== this.playback.current) return;
      this.speechAvailable = false;
      cancelTimer();
      cancelTimer = this.playback.after(run, Math.max(0, readingTime - (performance.now() - shownAt)), advance);
    });
  }
  
  private nextDialogue(): void {
    if (!this.dialogueSystem?.getIsPlaying()) return;
    this.dialogueSystem.next();
    if (this.dialogueSystem.getIsPlaying()) return;
    this.stopStory();
  }
  
  private stopStory(): void {
    this.playback.reset();
    this.cancelStoryTime?.();
    this.cancelStoryTime = undefined;
    this.stage?.cancelWalk();
    this.storyInProgress = false;
    this.dialogueSystem?.end();
    this.tts.stop();
    this.uiManager.hideSubtitles();
    this.director?.reset();
    this.characters.forEach(c => {
      c.lookAtCharacter(null);
      c.setEmotion('neutral');
    });
  }

  private changeDialogueSet(dialogueSetId: string): void {
    if (!this.dialogueSystem || !ALL_DIALOGUE_SETS.some(story => story.id === dialogueSetId)) return;
    if (this.storyInProgress) this.stopStory();
    this.dialogueSetManager.setCurrentDialogueSet(dialogueSetId);
    const story = this.dialogueSetManager.getCurrentDialogueSet();
    if (!story) return;
    this.dialogueSystem.setDialogueSet(story);
    this.uiManager.setDialogueInfo(story.title, story.description);
    this.uiManager.setActiveDialogueCard(story.id);
  }

  private async startStory(dialogueSetId: string): Promise<void> {
    if (!this.dialogueSystem || !this.stage || !this.director || !ALL_DIALOGUE_SETS.some(story => story.id === dialogueSetId)) return;
    this.closeYard();
    this.changeDialogueSet(dialogueSetId);
    const run = this.playback.reset();
    this.storyInProgress = true;
    this.speechAvailable = true;

    const location = getLocationForDialogue(dialogueSetId);
    const needWalk = !this.stage.isAt(location);
    if (this.timeControl?.isAutoByStory()) {
      this.cancelStoryTime = this.sceneManager.getTimeOfDay().transitionTo(location.hour, needWalk ? 5 : 3);
    }
    if (needWalk) {
      this.director.followWalk();
      await this.stage.goTo(location);
      if (run !== this.playback.current) return;
      this.director.establish(2.4);
    } else {
      this.director.reset();
    }
    this.playback.after(run, needWalk ? 1800 : 300, () => this.dialogueSystem?.start());
  }
  
  public start(): void {
    this.isRunning = true;
    this.animate();
  }
  
  public stop(): void {
    this.isRunning = false;
    this.stopStory();
    this.closeYard();
  }
  
  private animate(currentTime: number = 0): void {
    if (!this.isRunning) return;
    
    const deltaTime = currentTime - this.lastTime;
    this.lastTime = currentTime;
    
    const dtSec = Math.min(deltaTime, 100) / 1000;

    // Сначала режиссёр выбирает кадр, потом сцена (и камера) обновляются
    this.stage?.update();
    this.director?.update(dtSec);
    this.updateFootball(dtSec);

    // Обновление сцены
    this.sceneManager.update(deltaTime);
    this.audio.update(dtSec, this.sceneManager.getTimeOfDay().getState(), this.sceneManager.getCamera());
    
    // Рендеринг
    this.sceneManager.render();
    
    // Продолжение анимации
    requestAnimationFrame((time) => this.animate(time));
  }
  
  public dispose(): void {
    this.stop();
    this.yard?.dispose();
    this.audio.dispose();
    this.sceneManager.dispose();
  }
  
  // Геттеры для доступа к внутренним компонентам
  public getSceneManager(): SceneManagerInterface {
    return this.sceneManager;
  }
  
  public getUIManager(): UIManagerInterface {
    return this.uiManager;
  }
  
  public getTTS(): TTSInterface {
    return this.tts;
  }
  
  public getCharacters(): CharacterInterface[] {
    return this.characters;
  }
}
