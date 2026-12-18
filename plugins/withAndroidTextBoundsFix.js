const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

const APP_TEXT_VIEW_STYLE_NAME = 'AppTextViewStyle';
const APP_TEXT_VIEW_STYLE_PARENT = 'Widget.AppCompat.TextView';

/**
 * Disables Android 15+ (API 35+) `android:useBoundsForWidth` via `android:textViewStyle`.
 *
 * `AppCompatTextView` (`ReactTextView`) reads `android:useBoundsForWidth` from its
 * `textViewStyle` rather than directly from `AppTheme`. React Native's Android
 * TextLayoutManager measures intrinsic text width using advance widths while
 * Android 15/16 TextViews default to glyph ink bounds (`useBoundsForWidth = true`),
 * causing shrink-to-fit text (badges, times, header labels) to clip or wrap their
 * last character/word.
 */
module.exports = function withAndroidTextBoundsFix(config) {
  return withAndroidStyles(config, (mod) => {
    let styles = mod.modResults;

    // Remove any direct AppTheme item from earlier revisions if present.
    styles = AndroidConfig.Styles.assignStylesValue(styles, {
      add: false,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:useBoundsForWidth',
      value: 'false',
    });

    // Point AppTheme's default TextView style to AppTextViewStyle.
    styles = AndroidConfig.Styles.assignStylesValue(styles, {
      add: true,
      parent: AndroidConfig.Styles.getAppThemeGroup(),
      name: 'android:textViewStyle',
      value: `@style/${APP_TEXT_VIEW_STYLE_NAME}`,
    });

    const textViewStyleGroup = {
      name: APP_TEXT_VIEW_STYLE_NAME,
      parent: APP_TEXT_VIEW_STYLE_PARENT,
    };

    styles = AndroidConfig.Styles.assignStylesValue(styles, {
      add: true,
      parent: textViewStyleGroup,
      name: 'android:useBoundsForWidth',
      value: 'false',
      targetApi: '35',
    });

    styles = AndroidConfig.Styles.assignStylesValue(styles, {
      add: true,
      parent: textViewStyleGroup,
      name: 'android:shiftDrawingOffsetForStartOverhang',
      value: 'false',
      targetApi: '35',
    });

    mod.modResults = styles;
    return mod;
  });
};
