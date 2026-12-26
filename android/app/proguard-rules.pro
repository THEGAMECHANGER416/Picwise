# R8 rules for release builds. Most libraries bring their own.

# Unistyles and MMKV (through Nitro) find these classes and their members by
# name from C++, some only on rare paths such as a theme or font size change.
-keep class com.margelo.nitro.** { *; }
-keep class com.unistyles.** { *; }

# Glide (photo thumbnails) creates the modules named in the manifest, and its
# generated one, by reflection. Without these the app crashes on opening.
-keep class * implements com.bumptech.glide.module.GlideModule { <init>(...); }
-keep class * extends com.bumptech.glide.module.AppGlideModule { <init>(...); }
-keep class com.bumptech.glide.GeneratedAppGlideModuleImpl { *; }

# Readable stack traces in Play Console (with the mapping file in the bundle).
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
