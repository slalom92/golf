export const site = {
  name: "골프 런치모니터",
  description: "폰 카메라로 볼 스피드, 발사각, 예상 캐리를 재는 골프 런치모니터",
};

/** 새 기능의 페이지를 만들면 여기에 추가한다. 메뉴는 항목이 2개 이상일 때 보인다. */
export const navigation: { href: string; label: string }[] = [
  { href: "/live", label: "실시간 측정" },
  { href: "/monitor", label: "영상 분석" },
];
