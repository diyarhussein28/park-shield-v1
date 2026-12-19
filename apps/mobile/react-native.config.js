// Google Analytics for Firebase is linked on iOS only (design 2026-12-19): the Android app has no
// analytics module at all, so nothing changes there (Play data safety included).
module.exports = {
  dependencies: {
    '@react-native-firebase/analytics': { platforms: { android: null } },
  },
};
