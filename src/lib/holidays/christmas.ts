import { SnowStorm } from "./snow.ts";

export const christmas = async (): Promise<void> => {
  const snow = new SnowStorm({
    excludeMobile: false,
    snowStick: false,
  });
  snow.start();
};
