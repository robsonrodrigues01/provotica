/**
 * @provotica/tryon - motor/apresentacao.ts
 *
 * Apresentador de pose com descarte de quadros velhos e zero extrapolacao.
 * Se a pose tiver mais de 180 ms, ela e descartada para nao provocar salto ou tremor.
 */

import type { PoseCabeca } from '../tipos';

export const IDADE_MAXIMA_POSE_MS = 180;
export const MAX_POSE_AGE_MS = IDADE_MAXIMA_POSE_MS;

export class PosePresenter {
  private poseAtual: PoseCabeca | null = null;
  private idadeMaxMs: number;

  constructor(idadeMaxMs: number = IDADE_MAXIMA_POSE_MS) {
    this.idadeMaxMs = idadeMaxMs > 0 ? idadeMaxMs : IDADE_MAXIMA_POSE_MS;
  }

  public definirIdadeMaxima(idadeMaxMs: number): void {
    if (idadeMaxMs > 0) {
      this.idadeMaxMs = idadeMaxMs;
    }
  }

  public obterIdadeMaxima(): number {
    return this.idadeMaxMs;
  }

  public registrar(pose: PoseCabeca | null): void {
    this.poseAtual = pose;
  }

  public push(pose: PoseCabeca | null): void {
    this.registrar(pose);
  }

  public obter(agoraMs: number): PoseCabeca | null {
    const pose = this.poseAtual;
    if (!pose) return null;
    const idade = agoraMs - pose.instanteMs;
    if (idade < 0 || idade > this.idadeMaxMs) {
      return null;
    }
    return pose;
  }

  public sample(agoraMs: number): PoseCabeca | null {
    return this.obter(agoraMs);
  }

  public limpar(): void {
    this.poseAtual = null;
  }

  public reset(): void {
    this.limpar();
  }
}
