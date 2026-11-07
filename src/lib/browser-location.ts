import type { Coordinates } from "./data.ts";
import { validLocation } from "./event-location.ts";
// Called only by the user's location button. Never watch, persist or reverse-geocode a position.
export function locateOnce(
  geolocation: Pick<Geolocation, "getCurrentPosition"> | undefined,
  success: (point: Coordinates) => void,
  failure: (message: string) => void,
) {
  if (!geolocation) {
    failure(
      "Location is unavailable. Choose a reference point on the map instead.",
    );
    return;
  }
  geolocation.getCurrentPosition(
    (position) => {
      const point = {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
      if (validLocation(point)) success(point);
      else
        failure(
          "The device returned an invalid location. Choose a reference point on the map instead.",
        );
    },
    (error) => {
      failure(
        error.code === 1
          ? "Location permission was denied. Choose a reference point on the map instead."
          : "Your location could not be found. Choose a reference point on the map instead.",
      );
    },
    { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false },
  );
}
