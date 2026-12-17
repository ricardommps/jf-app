import "dotenv/config";

const isProductionBuild = ["production", "production-apk"].includes(
  process.env.EAS_BUILD_PROFILE,
);

export default {
  expo: {
    name: "FOLTZ",
    slug: "jfapp",
    owner: "jftreinos",
    version: "1.3.8",
    orientation: "portrait",
    icon: "./assets/images/jf_icone_app.png",
    scheme: "jfapp",
    userInterfaceStyle: "automatic",
    newArchEnabled: true,
    assetBundlePatterns: ["**/*"],

    runtimeVersion: { policy: "appVersion" },
    updates: {
      enabled: true,
      checkAutomatically: "ON_LOAD",
      fallbackToCacheTimeout: 0,
      url: "https://u.expo.dev/6ddb8b5c-3423-408e-b94b-f7dd9b7b14f7",
    },

    linking: {
      prefixes: ["jfapp://"],
    },

    ios: {
      bundleIdentifier: "com.jftreinos.jfapp",
      buildNumber: "47",
      supportsTablet: false,
      deploymentTarget: "15.1",
      infoPlist: {
        NSCameraUsageDescription:
          "Para você tirar uma foto de perfil com a câmera.",
        UIBackgroundModes: ["remote-notification"],
        CFBundleURLTypes: [
          { CFBundleURLName: "jfapp", CFBundleURLSchemes: ["jfapp"] },
        ],
        ITSAppUsesNonExemptEncryption: false,
        UIViewControllerBasedStatusBarAppearance: false,
        UIStatusBarStyle: "UIStatusBarStyleLightContent",
      },
    },

    android: {
      package: "com.jftreinos.jfapp",
      versionCode: 47,
      compileSdkVersion: 36,
      targetSdkVersion: 36,
      minSdkVersion: 21,
      buildToolsVersion: "36.0.0",
      adaptiveIcon: {
        foregroundImage: "./assets/images/jf_icone_app.png",
        backgroundColor: "#000000",
      },
      softwareKeyboardLayoutMode: "resize",
      intentFilters: [
        {
          action: "android.intent.action.VIEW",
          category: [
            "android.intent.category.DEFAULT",
            "android.intent.category.BROWSABLE",
          ],
          data: {
            scheme: "jfapp",
            host: "strava-success",
          },
        },
      ],
      permissions: [
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
      ],
      blockedPermissions: [
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
      ],
      googleServicesFile: "./google-services.json",
    },

    plugins: [
      [
        "expo-build-properties",
        {
          android: {
            compileSdkVersion: 36,
            targetSdkVersion: 36,
            buildToolsVersion: "36.0.0",
          },
          ios: { useFrameworks: "static", deploymentTarget: "15.1" },
        },
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/images/jf_icone_app.png",
          imageWidth: 300,
          resizeMode: "contain",
          backgroundColor: "#000000",
        },
      ],
      [
        "expo-notifications",
        {
          icon: "./assets/images/jf_logo_icone_push.png",
          color: "#ffffff",
          defaultChannel: "default",
          enableBackgroundRemoteNotifications: true,
          sounds: [],
        },
      ],
      [
        "expo-image-picker",
        {
          cameraPermission: "Para você tirar uma foto de perfil com a câmera.",
        },
      ],
      [
        "expo-share-intent",
        {
          iosActivationRules: {
            NSExtensionActivationSupportsText: true,
            NSExtensionActivationSupportsWebURLWithMaxCount: 1,
          },
          androidIntentFilters: ["text/plain"],
          androidMainActivityAttributes: { "android:launchMode": "singleTask" },
        },
      ],
      "./plugins/garmin-share-launch.js",
      "./plugins/fix-firebase-pods.js",
      "expo-font",
      "expo-secure-store",
    ],

    experiments: { typedRoutes: true },

    extra: {
      eas: { projectId: "6ddb8b5c-3423-408e-b94b-f7dd9b7b14f7" },

      // 🔹 Variáveis de ambiente para runtime
      APP_ENV: isProductionBuild ? "prod" : process.env.APP_ENV,
      EXPO_PUBLIC_API_URL: isProductionBuild
        ? "https://jf-app-api.vercel.app"
        : process.env.EXPO_PUBLIC_API_URL,
      EXPO_PUBLIC_IS_DEV: isProductionBuild
        ? "false"
        : process.env.EXPO_PUBLIC_IS_DEV,
      EXPO_PUBLIC_ENABLE_LINKING: process.env.EXPO_PUBLIC_ENABLE_LINKING,
      EXPO_PUBLIC_STRAVA_REDIRECT_URI:
        process.env.EXPO_PUBLIC_STRAVA_REDIRECT_URI,
      PHONENUMBER: process.env.PHONENUMBER,
      URLAPP: process.env.URLAPP,
      EXPO_PUBLIC_SENTRY_DSN: process.env.EXPO_PUBLIC_SENTRY_DSN,
      EXPO_PUBLIC_ENVIRONMENT: isProductionBuild
        ? "production"
        : process.env.EXPO_PUBLIC_ENVIRONMENT,
    },

    notification: {
      icon: "./assets/images/jf_logo_icone_push.png",
      color: "#ffffff",
    },

    hooks: {
      postPublish: [
        {
          file: "sentry-expo/upload-sourcemaps",
          config: {
            organization: process.env.SENTRY_ORG,
            project: process.env.SENTRY_PROJECT,
            authToken: process.env.SENTRY_AUTH_TOKEN,
          },
        },
      ],
    },
  },
};
