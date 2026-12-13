# Room finds a database's generated class by name and calls its empty constructor, which R8's
# full mode removes; WorkManager, which Glance runs on, opens its database this way at launch.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
