const appJson = require('./app.json');

const googleIosUrlScheme =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim() ||
  'com.googleusercontent.apps.placeholder';

const plugins = [
  ...(appJson.expo.plugins || []).map((plugin) => {
    if (plugin === '@react-native-google-signin/google-signin') {
      return [
        '@react-native-google-signin/google-signin',
        {
          iosUrlScheme: googleIosUrlScheme,
        },
      ];
    }
    return plugin;
  }),
  './plugins/withAndroidTextBoundsFix',
];

module.exports = {
  expo: {
    ...appJson.expo,
    ios: {
      ...appJson.expo.ios,
      bundleIdentifier: 'com.jbdev23.easycare',
    },
    plugins,
  },
};
