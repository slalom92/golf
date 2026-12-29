/**
 * 두 폰에서 따로 도착하는 결과를 같은 샷으로 묶는다.
 * 옆 결과가 기준이고, 뒤 결과가 제때 오지 않으면 옆 결과만으로 확정한다.
 */
export class ShotPairer<S, R> {
  private side: { value: S; timer: ReturnType<typeof setTimeout> } | null = null;
  private rear: { value: R; at: number } | null = null;

  constructor(private readonly onShot: (side: S, rear: R | null) => void, private readonly windowMs = 1500) {}

  addSide(value: S, expectRear: boolean) {
    this.flush();
    const rear = this.rear;
    this.rear = null;
    if (rear && Date.now() - rear.at <= this.windowMs) return this.onShot(value, rear.value);
    if (!expectRear) return this.onShot(value, null);
    this.side = { value, timer: setTimeout(() => this.flush(), this.windowMs) };
  }

  addRear(value: R) {
    if (!this.side) {
      this.rear = { value, at: Date.now() };
      return;
    }
    const { value: side, timer } = this.side;
    clearTimeout(timer);
    this.side = null;
    this.onShot(side, value);
  }

  /** 기다리던 샷을 지금 확정 */
  flush() {
    if (!this.side) return;
    const { value, timer } = this.side;
    clearTimeout(timer);
    this.side = null;
    this.onShot(value, null);
  }
}
