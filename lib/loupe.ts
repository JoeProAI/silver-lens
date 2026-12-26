export type CoverBox = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export function mapCoverPoint(
  clientX: number,
  clientY: number,
  box: CoverBox,
  videoWidth: number,
  videoHeight: number,
): { sourceX: number; sourceY: number } {
  const scale = Math.max(box.width / videoWidth, box.height / videoHeight);
  const displayedWidth = videoWidth * scale;
  const displayedHeight = videoHeight * scale;
  const offsetX = (box.width - displayedWidth) / 2;
  const offsetY = (box.height - displayedHeight) / 2;
  return {
    sourceX: (clientX - box.left - offsetX) / scale,
    sourceY: (clientY - box.top - offsetY) / scale,
  };
}
