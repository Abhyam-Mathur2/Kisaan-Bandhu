import { useEffect, useState } from "react";

export function useUserCoordinates() {
  const [coords, setCoords] = useState({ lat: null, lon: null });

  useEffect(() => {
    if (!navigator.geolocation) {
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({
          lat: position.coords.latitude,
          lon: position.coords.longitude,
        });
      },
      () => setCoords({ lat: null, lon: null }),
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 600000,
      }
    );
  }, []);

  return coords;
}
