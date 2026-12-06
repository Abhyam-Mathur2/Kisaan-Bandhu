export async function fetchLocationAlerts() {
  return [];
}

export async function subscribeToLocationAlerts(location, onAlerts, onError) {
  if (!location) {
    throw new Error("A location is required to load weather alerts.");
  }

  let active = true;
  fetchLocationAlerts(location)
    .then((alerts) => {
      if (active) {
        onAlerts(alerts);
      }
    })
    .catch((error) => {
      if (active) {
        onError(error);
      }
    });

  return () => {
    active = false;
  };
}
