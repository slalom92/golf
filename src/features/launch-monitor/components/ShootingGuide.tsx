import styles from "./launch-monitor.module.css";

export function ShootingGuide() {
  return (
    <section className="band soft">
      <h2>정확하게 찍는 법</h2>
      <ol className={styles.guide}>
        <li>폰을 삼각대에 고정하고, 공이 날아가는 방향과 직각으로 옆에서 찍습니다. 공이 맞지 않도록 타구 방향을 피해 2~3m 떨어지세요.</li>
        <li>240fps 이상 슬로모션으로, 되도록 야외 햇빛에서 찍습니다. 공이 길게 번져 보이면 번진 자국의 가운데를 찍으세요.</li>
        <li>길이를 아는 막대를 공 바로 옆에 목표 방향으로 수평이 되게 놓습니다. 막대가 공보다 카메라에 가깝거나 멀면 속도가 그만큼 틀립니다.</li>
        <li>공 위치는 임팩트가 지난 프레임부터 3개 이상 찍습니다. 티 위에 멈춰 있는 공은 찍지 마세요.</li>
        <li>옆에서 본 영상 하나로는 좌우 방향과 스핀을 잴 수 없습니다. 영상은 이 기기 안에서만 처리합니다.</li>
      </ol>
    </section>
  );
}
