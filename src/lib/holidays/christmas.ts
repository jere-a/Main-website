export const christmas = async (): Promise<void> => {
  const flakes = document.createElement("div");
  flakes.className = "flakes";
  for (let i = 0; i < 70; i++) {
    const flake = document.createElement("span");
    flake.className = "flake";
    flakes.appendChild(flake);
  }
  document.body.append(flakes);
};
