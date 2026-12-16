# kotlinx.serialization keeps its generated serializers through its own consumer rules.
-keepattributes *Annotation*, InnerClasses
-dontnote kotlinx.serialization.**

# Release builds log nothing from the app (#48): status lines and connection errors can contain the
# server address. Debug builds keep the logs.
-assumenosideeffects class android.util.Log {
    public static int v(...);
    public static int d(...);
    public static int i(...);
    public static int w(...);
    public static int e(...);
}
