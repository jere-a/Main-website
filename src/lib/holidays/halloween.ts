export const halloween = async () => {
  document.querySelectorAll("p").forEach((p) => {
    p.classList.add("halloween");
    if (p.classList.contains("holidays")) {
      p.classList.add("butcherman");
    }
  });
};
