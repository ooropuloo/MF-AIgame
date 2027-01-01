# 素材出處與授權

## 音效

<!-- audio:start 由 tools/audio/credits.py 產生，請勿手改 -->

`public/assets/audio/`：短音 421 檔（打包在 `sfx.bin`）、循環與配樂 16 檔，共 12.8 MB。
全部由 `tools/audio/build.py` 從下列素材裁切、變調、濾波、混合而成，沒有直接使用任何商業遊戲的音檔。

| 來源 | 授權 | 檔數 | 說明 |
|---|---|---|---|
| [Free Firearm Sound Library](https://github.com/buddingmonkey/FreeFirearmsSFXLibrary)（Ben Jaszczak） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 80 | 槍聲、槍機、換彈 |
| Freesound（經 [FSD50K](https://zenodo.org/records/4060432) 取得） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 244 | 擊中、腳步、門、爆炸、坦克、環境、樂器取樣 |
| Freesound（經 FSD50K 取得） | CC BY（逐檔列於下表） | 4 | **必須標示作者**，隨遊戲發佈的 `public/assets/audio/CREDITS.txt` 已列出 |
| 程式合成（numpy） | 自製 | — | 完全不含外部素材：heartbeat、radio_squelch。另有低頻推力、殘響、弦樂質感、低鳴等合成層混在其他音效裡 |

殘響脈衝與爆炸耳鳴由 `src/core/audio.js` 即時合成，沒有音檔。

### CC BY：需要標示作者

| 編號 | 原標題 | 作者 | 授權 | 用在 |
|---|---|---|---|---|
| [96630](https://freesound.org/people/CGEffex/sounds/96630/) | Ricochet metal2.wav | CGEffex | CC BY 3.0 | ricochet |
| [96635](https://freesound.org/people/CGEffex/sounds/96635/) | Ricochet wood2.wav | CGEffex | CC BY 3.0 | ricochet |
| [218888](https://freesound.org/people/qubodup/sounds/218888/) | Door Smash 3 | qubodup | CC BY 3.0 | door_kick |
| [218889](https://freesound.org/people/qubodup/sounds/218889/) | Door Smash 2 | qubodup | CC BY 3.0 | door_kick |

### CC0：Freesound

| 編號 | 原標題 | 作者 | 授權 | 用在 |
|---|---|---|---|---|
| [59994](https://freesound.org/people/qubodup/sounds/59994/) | swosh-07.flac | qubodup | CC0 1.0 | melee、throw |
| [60007](https://freesound.org/people/qubodup/sounds/60007/) | Swipe Whoosh | qubodup | CC0 1.0 | melee、throw |
| [60013](https://freesound.org/people/qubodup/sounds/60013/) | Clean Whoosh Sound | qubodup | CC0 1.0 | melee |
| [67470](https://freesound.org/people/qubodup/sounds/67470/) | m67_fragmentation_grenade_explosion_2.flac | qubodup | CC0 1.0 | explosion_near |
| [67473](https://freesound.org/people/qubodup/sounds/67473/) | m67_fragmentation_grenade_explosion_3_no_echo.flac | qubodup | CC0 1.0 | explosion_near |
| [67474](https://freesound.org/people/qubodup/sounds/67474/) | m67_fragmentation_grenade_explosion_4.flac | qubodup | CC0 1.0 | explosion_near |
| [67519](https://freesound.org/people/qubodup/sounds/67519/) | m1a1_abrams_canon_shot_1.flac | qubodup | CC0 1.0 | tank_fire |
| [67522](https://freesound.org/people/qubodup/sounds/67522/) | m1a1_abrams_canon_shot_3.flac | qubodup | CC0 1.0 | tank_fire |
| [67629](https://freesound.org/people/qubodup/sounds/67629/) | voice_male_radio_drop_the_weapon_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67634](https://freesound.org/people/qubodup/sounds/67634/) | voice_male_radio_get_the_guy_in_the_field_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67635](https://freesound.org/people/qubodup/sounds/67635/) | voice_male_radio_get_the_guy_in_the_field_2.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67639](https://freesound.org/people/qubodup/sounds/67639/) | voice_male_radio_hes_wounded_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67641](https://freesound.org/people/qubodup/sounds/67641/) | voice_male_radio_hit_em_2.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67644](https://freesound.org/people/qubodup/sounds/67644/) | voice_male_radio_im_engaging_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67647](https://freesound.org/people/qubodup/sounds/67647/) | voice_male_radio_location_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67650](https://freesound.org/people/qubodup/sounds/67650/) | voice_male_radio_auto_range_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67651](https://freesound.org/people/qubodup/sounds/67651/) | voice_male_radio_positive_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67655](https://freesound.org/people/qubodup/sounds/67655/) | voice_male_radio_roger_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67656](https://freesound.org/people/qubodup/sounds/67656/) | voice_male_radio_roger_2.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67660](https://freesound.org/people/qubodup/sounds/67660/) | voice_male_radio_roger_6.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67662](https://freesound.org/people/qubodup/sounds/67662/) | voice_male_radio_roger_that_2.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67663](https://freesound.org/people/qubodup/sounds/67663/) | voice_male_radio_second_one_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67665](https://freesound.org/people/qubodup/sounds/67665/) | voice_male_radio_stand_by_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67666](https://freesound.org/people/qubodup/sounds/67666/) | voice_male_radio_take_the_shot_1.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [67669](https://freesound.org/people/qubodup/sounds/67669/) | voice_male_radio_who_to_engage_2.flac | qubodup | CC0 1.0 | radio_alert、radio_combat、radio_down、radio_idle |
| [90143](https://freesound.org/people/pengo_au/sounds/90143/) | steam_burst.wav | pengo_au | CC0 1.0 | steam_burst |
| [132929](https://freesound.org/people/CkSned/sounds/132929/) | Explosion and Rubble/Debris | CkSned | CC0 1.0 | explosion_near、impact_plaster、rubble、tank_explode |
| [144890](https://freesound.org/people/Adam_N/sounds/144890/) | Crack_of_branch.wav | Adam_N | CC0 1.0 | amb_forest、branch |
| [144945](https://freesound.org/people/Adam_N/sounds/144945/) | Crack_of_branch_2.wav | Adam_N | CC0 1.0 | amb_forest、branch |
| [147867](https://freesound.org/people/letssfx/sounds/147867/) | shatter.wav | letssfx | CC0 1.0 | ceramic_break、impact_tile |
| [148972](https://freesound.org/people/Adam_N/sounds/148972/) | Squelch_4.wav | Adam_N | CC0 1.0 | impact_flesh |
| [162260](https://freesound.org/people/qubodup/sounds/162260/) | Railgun - Extremely LOUD Cannon | qubodup | CC0 1.0 | explosion_far |
| [164220](https://freesound.org/people/Adam_N/sounds/164220/) | Thud_metallic_1.wav | Adam_N | CC0 1.0 | grenade_bounce、impact_helmet |
| [164494](https://freesound.org/people/Adam_N/sounds/164494/) | Creak_floorboard 01.wav | Adam_N | CC0 1.0 | amb_ward、creak_wood |
| [164561](https://freesound.org/people/Adam_N/sounds/164561/) | Clang metallic 2.wav | Adam_N | CC0 1.0 | grenade_bounce、impact_metal |
| [164562](https://freesound.org/people/Adam_N/sounds/164562/) | Clang metallic 1.wav | Adam_N | CC0 1.0 | grenade_bounce、hit_head、impact_helmet |
| [164566](https://freesound.org/people/Adam_N/sounds/164566/) | Door impact 1.wav | Adam_N | CC0 1.0 | door_locked |
| [164663](https://freesound.org/people/Adam_N/sounds/164663/) | Door_slam_2.wav | Adam_N | CC0 1.0 | door_close |
| [171758](https://freesound.org/people/Adam_N/sounds/171758/) | Groan_male_normalised.wav | Adam_N | CC0 1.0 | enemy_death |
| [172407](https://freesound.org/people/EagleStealthTeam/sounds/172407/) | Creaking Metal - With Metallic Reverb | EagleStealthTeam | CC0 1.0 | amb_corridor、groan_metal、tank_explode |
| [182429](https://freesound.org/people/qubodup/sounds/182429/) | Explosion | qubodup | CC0 1.0 | explosion_near、tank_explode |
| [182431](https://freesound.org/people/qubodup/sounds/182431/) | Explosive 1 v2 [DOD 130303].flac | qubodup | CC0 1.0 | explosion_near、tank_explode、tank_fire |
| [182713](https://freesound.org/people/qubodup/sounds/182713/) | Keychain Movement.flac | qubodup | CC0 1.0 | body_fall、door_locked、gear、jump、land、melee_hit、pickup_item、weapon_draw |
| [182797](https://freesound.org/people/qubodup/sounds/182797/) | Windy Explosion.flac | qubodup | CC0 1.0 | tank_explode |
| [182904](https://freesound.org/people/toiletrolltube/sounds/182904/) | kitchen window 15 - 3.2.11.wav | toiletrolltube | CC0 1.0 | amb_ward、wind_gust |
| [182923](https://freesound.org/people/toiletrolltube/sounds/182923/) | living room window 11 - 3.2.11.wav | toiletrolltube | CC0 1.0 | amb_corridor |
| [183450](https://freesound.org/people/corkscr3w/sounds/183450/) | Wood Crack 5 | corkscr3w | CC0 1.0 | door_kick、impact_wood、wood_break |
| [183453](https://freesound.org/people/corkscr3w/sounds/183453/) | Wood Crack 1 | corkscr3w | CC0 1.0 | door_kick、impact_wood、wood_break |
| [184275](https://freesound.org/people/qubodup/sounds/184275/) | Distant Tank Shots.flac | qubodup | CC0 1.0 | rumble_far、tank_fire_far |
| [186951](https://freesound.org/people/ReadeOnly/sounds/186951/) | cannon_boom7.wav | ReadeOnly | CC0 1.0 | explosion_near、tank_fire |
| [187676](https://freesound.org/people/qubodup/sounds/187676/) | Driving Tank Engine.flac | qubodup | CC0 1.0 | tank_move |
| [187767](https://freesound.org/people/qubodup/sounds/187767/) | Cannon Shot | qubodup | CC0 1.0 | explosion_far、rumble_far |
| [193058](https://freesound.org/people/Nomadyag/sounds/193058/) | ratchet.wav | Nomadyag | CC0 1.0 | music_boss、music_combat |
| [203368](https://freesound.org/people/C_Rogers/sounds/203368/) | glass-shattering-hit_01.ogg | C_Rogers | CC0 1.0 | glass_break、impact_glass |
| [203372](https://freesound.org/people/C_Rogers/sounds/203372/) | glass-shattering_04.ogg | C_Rogers | CC0 1.0 | glass_break、impact_glass |
| [203373](https://freesound.org/people/C_Rogers/sounds/203373/) | glass-shattering_03.ogg | C_Rogers | CC0 1.0 | impact_glass |
| [203374](https://freesound.org/people/C_Rogers/sounds/203374/) | glass-shattering_02.ogg | C_Rogers | CC0 1.0 | glass_break、impact_glass |
| [208689](https://freesound.org/people/Ownederd/sounds/208689/) | jacket zipping and rustling | Ownederd | CC0 1.0 | body_fall、cloth、gear、heal、hurt、land、melee、pickup_ammo、step_soft |
| [208696](https://freesound.org/people/peridactyloptrix/sounds/208696/) | Glass smash under boot (+ footsteps) | peridactyloptrix | CC0 1.0 | step_glass、step_tile |
| [209393](https://freesound.org/people/peridactyloptrix/sounds/209393/) | Kung Fu punch 2 | peridactyloptrix | CC0 1.0 | hit_head、hurt、impact_cloth、impact_flesh、impact_helmet |
| [214191](https://freesound.org/people/kikuchiyo/sounds/214191/) | ceramicCups3.wav | kikuchiyo | CC0 1.0 | ceramic_break、grenade_bounce、impact_concrete、impact_tile |
| [216878](https://freesound.org/people/CastIronCarousel/sounds/216878/) | Squeaky door opened quickly.wav | CastIronCarousel | CC0 1.0 | door_locked、door_open |
| [216881](https://freesound.org/people/CastIronCarousel/sounds/216881/) | opening squeaky wooden door.wav | CastIronCarousel | CC0 1.0 | door_open |
| [233606](https://freesound.org/people/Agaxly/sounds/233606/) | Breaking Glass #2.wav | Agaxly | CC0 1.0 | ceramic_break、impact_tile |
| [234782](https://freesound.org/people/wubitog/sounds/234782/) | Steam/hiss | wubitog | CC0 1.0 | steam_burst |
| [240475](https://freesound.org/people/Godowan/sounds/240475/) | velcro3.wav | Godowan | CC0 1.0 | pickup_health |
| [240478](https://freesound.org/people/Godowan/sounds/240478/) | velcro.wav | Godowan | CC0 1.0 | heal |
| [245410](https://freesound.org/people/Spankous/sounds/245410/) | breaking glass.wav | Spankous | CC0 1.0 | glass_break |
| [248258](https://freesound.org/people/stondi/sounds/248258/) | floorboards creaking | stondi | CC0 1.0 | amb_ward、creak_wood、step_wood |
| [249931](https://freesound.org/people/hintringer/sounds/249931/) | pressing a light toggle switch | hintringer | CC0 1.0 | eye_on、flashlight、nvg_on |
| [253628](https://freesound.org/people/KingBowser/sounds/253628/) | Compressors #2.ogg | KingBowser | CC0 1.0 | amb_basement |
| [256857](https://freesound.org/people/Kodack/sounds/256857/) | Punching a Door | Kodack | CC0 1.0 | door_kick |
| [267893](https://freesound.org/people/coolguy244e/sounds/267893/) | Bullet Hit Metal | coolguy244e | CC0 1.0 | impact_metal |
| [272556](https://freesound.org/people/sturmankin/sounds/272556/) | lino_17c_boots_run.wav | sturmankin | CC0 1.0 | step_glass、step_tile |
| [272557](https://freesound.org/people/sturmankin/sounds/272557/) | lino_18c_trekkingboots_run.wav | sturmankin | CC0 1.0 | step_tile |
| [273116](https://freesound.org/people/sturmankin/sounds/273116/) | paving_17c_boots_run.wav | sturmankin | CC0 1.0 | jump、land、step_concrete、step_metal |
| [273117](https://freesound.org/people/sturmankin/sounds/273117/) | paving_18c_trekkingboots_run.wav | sturmankin | CC0 1.0 | land、step_concrete、step_metal |
| [273399](https://freesound.org/people/sturmankin/sounds/273399/) | wood_17c_boots_run.wav | sturmankin | CC0 1.0 | step_wood |
| [273409](https://freesound.org/people/sturmankin/sounds/273409/) | wood_18c_trekkingboots_run.wav | sturmankin | CC0 1.0 | step_wood |
| [273647](https://freesound.org/people/qyxs/sounds/273647/) | Glass Bottle Shatter.wav | qyxs | CC0 1.0 | impact_glass |
| [278930](https://freesound.org/people/sturmankin/sounds/278930/) | soil_17c_boots_run.wav | sturmankin | CC0 1.0 | step_dirt |
| [278931](https://freesound.org/people/sturmankin/sounds/278931/) | soil_18c_trekkingboots_run.wav | sturmankin | CC0 1.0 | step_dirt、step_gravel、step_soft |
| [319529](https://freesound.org/people/Vehicle/sounds/319529/) | metal-hammer-hit-01.wav | Vehicle | CC0 1.0 | music_boss、music_combat、st_boss、tank_hit、tank_hit_weak |
| [321143](https://freesound.org/people/rodincoil/sounds/321143/) | Concrete and Glass breaking in dumpster | rodincoil | CC0 1.0 | glass_break、impact_concrete、impact_plaster |
| [332661](https://freesound.org/people/Reitanna/sounds/332661/) | big thud.wav | Reitanna | CC0 1.0 | impact_plaster |
| [332668](https://freesound.org/people/Reitanna/sounds/332668/) | big thud2.wav | Reitanna | CC0 1.0 | impact_plaster、wood_break |
| [333449](https://freesound.org/people/noisesounds/sounds/333449/) | centraleverwarming .wav | noisesounds | CC0 1.0 | amb_basement、steam_loop |
| [337226](https://freesound.org/people/Anthousai/sounds/337226/) | pentax me - shutter 01.wav | Anthousai | CC0 1.0 | ui_hover |
| [337233](https://freesound.org/people/Anthousai/sounds/337233/) | bullet shells - single - consolidated.wav | Anthousai | CC0 1.0 | casing_*（6）、pickup_ammo |
| [337236](https://freesound.org/people/Anthousai/sounds/337236/) | bullet shells - handfull - consolidated.wav | Anthousai | CC0 1.0 | casing_concrete、casing_metal、casing_shotgun、casing_tile |
| [340496](https://freesound.org/people/mickyman5000/sounds/340496/) | Metallic_Barrel_Hits_Various.wav | mickyman5000 | CC0 1.0 | step_metal、tank_explode、tank_tracks |
| [340523](https://freesound.org/people/mickyman5000/sounds/340523/) | Metallic_Ringing_Clicks_Hits.wav | mickyman5000 | CC0 1.0 | impact_helmet、impact_metal、music_boss、music_combat、st_scare |
| [340567](https://freesound.org/people/mickyman5000/sounds/340567/) | Hollow_Thuds_Many.wav | mickyman5000 | CC0 1.0 | amb_basement、amb_corridor、amb_ward、pipe_knock |
| [340594](https://freesound.org/people/mickyman5000/sounds/340594/) | Drill_Held_Slow.wav | mickyman5000 | CC0 1.0 | tank_turret |
| [340632](https://freesound.org/people/mickyman5000/sounds/340632/) | Factory_Crane_Bang.wav | mickyman5000 | CC0 1.0 | tank_hit_weak、tank_reload |
| [340686](https://freesound.org/people/mickyman5000/sounds/340686/) | JCB_Hydraulic_Power_Steering.wav | mickyman5000 | CC0 1.0 | tank_turret |
| [340687](https://freesound.org/people/mickyman5000/sounds/340687/) | JCB_Moving.wav | mickyman5000 | CC0 1.0 | tank_move |
| [340728](https://freesound.org/people/mickyman5000/sounds/340728/) | JCB_Engine_High_Revs.wav | mickyman5000 | CC0 1.0 | tank_move |
| [340733](https://freesound.org/people/mickyman5000/sounds/340733/) | JCB_Bucket_Rattling.wav | mickyman5000 | CC0 1.0 | tank_tracks |
| [346692](https://freesound.org/people/Adam_N/sounds/346692/) | Body fall_04.wav | Adam_N | CC0 1.0 | body_fall、land |
| [346693](https://freesound.org/people/Adam_N/sounds/346693/) | Body fall_03.wav | Adam_N | CC0 1.0 | body_fall |
| [346694](https://freesound.org/people/Adam_N/sounds/346694/) | Body fall_02.wav | Adam_N | CC0 1.0 | body_fall、land |
| [346695](https://freesound.org/people/Adam_N/sounds/346695/) | Body fall_01.wav | Adam_N | CC0 1.0 | body_fall、land |
| [348243](https://freesound.org/people/newagesoup/sounds/348243/) | PUNCH-BOXING-02.wav | newagesoup | CC0 1.0 | hurt、impact_flesh、melee_hit |
| [349265](https://freesound.org/people/Adam_N/sounds/349265/) | Clatter wood_02.wav | Adam_N | CC0 1.0 | wood_break |
| [349269](https://freesound.org/people/Adam_N/sounds/349269/) | Clatter wood_06.wav | Adam_N | CC0 1.0 | wood_break |
| [349271](https://freesound.org/people/Adam_N/sounds/349271/) | Clatter wood_10.wav | Adam_N | CC0 1.0 | body_fall、wood_break |
| [349273](https://freesound.org/people/Adam_N/sounds/349273/) | Clatter wood_11.wav | Adam_N | CC0 1.0 | wood_break |
| [353799](https://freesound.org/people/monte32/sounds/353799/) | Footsteps_6_Dirt_shoe.wav | monte32 | CC0 1.0 | casing_dirt、grenade_bounce_soft、impact_dirt、step_dirt |
| [354102](https://freesound.org/people/Bini_trns/sounds/354102/) | single small branch snapping, close up, high frequency, H6.wav | Bini_trns | CC0 1.0 | amb_forest、branch、impact_wood |
| [354103](https://freesound.org/people/Bini_trns/sounds/354103/) | few small branches snapping, close up, high frequency,H6.wav | Bini_trns | CC0 1.0 | door_kick、fire_loop、impact_wood、wood_break |
| [361414](https://freesound.org/people/toiletrolltube/sounds/361414/) | 160928_0049 wind.wav | toiletrolltube | CC0 1.0 | amb_ward |
| [362431](https://freesound.org/people/AlexanderChe/sounds/362431/) | basement Pravdi st. 24 160928_0260.wav | AlexanderChe | CC0 1.0 | amb_basement |
| [367052](https://freesound.org/people/TheBuilder15/sounds/367052/) | Wooden door creaking | TheBuilder15 | CC0 1.0 | door_open |
| [369924](https://freesound.org/people/mephisto_egmont/sounds/369924/) | Metal Doors Close.wav | mephisto_egmont | CC0 1.0 | door_metal_close、door_metal_open |
| [372713](https://freesound.org/people/Samulis/sounds/372713/) | Cello Section - tight pizzicato - C2 (pizzT_C1_v1_RR1.wav) | Samulis | CC0 1.0 | music_calm、st_checkpoint、st_done |
| [372730](https://freesound.org/people/Samulis/sounds/372730/) | Cello Section - tight pizzicato - E2 (pizzT_E1_v2_RR1.wav) | Samulis | CC0 1.0 | music_calm |
| [372734](https://freesound.org/people/Samulis/sounds/372734/) | Cello Section - tight pizzicato - F#2 (pizzT_G1_v2_RR1.wav) | Samulis | CC0 1.0 | music_calm、st_done、st_objective |
| [372739](https://freesound.org/people/Samulis/sounds/372739/) | Cello Section - tight pizzicato - C2 (pizzT_C1_v1_RR2.wav) | Samulis | CC0 1.0 | music_calm、st_objective |
| [372756](https://freesound.org/people/Samulis/sounds/372756/) | Cello Section - tight pizzicato - E2 (pizzT_E1_v2_RR2.wav) | Samulis | CC0 1.0 | music_calm |
| [372760](https://freesound.org/people/Samulis/sounds/372760/) | Cello Section - tight pizzicato - F#2 (pizzT_G1_v2_RR2.wav) | Samulis | CC0 1.0 | music_calm、st_checkpoint、st_done |
| [372762](https://freesound.org/people/Samulis/sounds/372762/) | Cello Section - spiccato - A3 (spic_A2_v1_RR1.wav) | Samulis | CC0 1.0 | music_combat |
| [372766](https://freesound.org/people/Samulis/sounds/372766/) | Cello Section - spiccato - C4 (spic_C3_v1_RR1.wav) | Samulis | CC0 1.0 | music_combat |
| [372767](https://freesound.org/people/Samulis/sounds/372767/) | Cello Section - spiccato - D3 (spic_D2_v1_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372769](https://freesound.org/people/Samulis/sounds/372769/) | Cello Section - spiccato - E2 (spic_E1_v1_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372771](https://freesound.org/people/Samulis/sounds/372771/) | Cello Section - spiccato - E#3 (spic_F2_v1_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372773](https://freesound.org/people/Samulis/sounds/372773/) | Cello Section - spiccato - F#2 (spic_G1_v1_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372775](https://freesound.org/people/Samulis/sounds/372775/) | Cello Section - spiccato - A3 (spic_A2_v2_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372776](https://freesound.org/people/Samulis/sounds/372776/) | Cello Section - spiccato - B2 (spic_B1_v2_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372782](https://freesound.org/people/Samulis/sounds/372782/) | Cello Section - spiccato - E2 (spic_E1_v2_RR1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372788](https://freesound.org/people/Samulis/sounds/372788/) | Cello Section - spiccato - A3 (spic_A2_v1_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372791](https://freesound.org/people/Samulis/sounds/372791/) | Cello Section - spiccato - C2 (spic_C1_v1_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372793](https://freesound.org/people/Samulis/sounds/372793/) | Cello Section - spiccato - D3 (spic_D2_v1_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372799](https://freesound.org/people/Samulis/sounds/372799/) | Cello Section - spiccato - F#2 (spic_G1_v1_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372802](https://freesound.org/people/Samulis/sounds/372802/) | Cello Section - spiccato - B2 (spic_B1_v2_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372805](https://freesound.org/people/Samulis/sounds/372805/) | Cello Section - spiccato - C4 (spic_C3_v2_RR2.wav) | Samulis | CC0 1.0 | music_combat |
| [372806](https://freesound.org/people/Samulis/sounds/372806/) | Cello Section - spiccato - D3 (spic_D2_v2_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372808](https://freesound.org/people/Samulis/sounds/372808/) | Cello Section - spiccato - E2 (spic_E1_v2_RR2.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [372815](https://freesound.org/people/Samulis/sounds/372815/) | Cello Section - vibrato sustain - B2 (susvib_B1_v1_1.wav) | Samulis | CC0 1.0 | music_menu、st_win |
| [372817](https://freesound.org/people/Samulis/sounds/372817/) | Cello Section - vibrato sustain - C2 (susvib_C1_v1_1.wav) | Samulis | CC0 1.0 | music_calm、music_menu、st_win |
| [372821](https://freesound.org/people/Samulis/sounds/372821/) | Cello Section - vibrato sustain - E2 (susvib_E1_v1_1.wav) | Samulis | CC0 1.0 | music_calm、music_menu |
| [372824](https://freesound.org/people/Samulis/sounds/372824/) | Cello Section - vibrato sustain - E#3 (susvib_F2_v1_1.wav) | Samulis | CC0 1.0 | music_menu |
| [372833](https://freesound.org/people/Samulis/sounds/372833/) | Cello Section - vibrato sustain - D3 (susvib_D2_v3_1.wav) | Samulis | CC0 1.0 | music_menu |
| [372842](https://freesound.org/people/Samulis/sounds/372842/) | Cello Section - tremolo - B2 (trem_B1_v1_1.wav) | Samulis | CC0 1.0 | st_dead |
| [372858](https://freesound.org/people/Samulis/sounds/372858/) | Cello Section - tremolo - D3 (trem_D2_v2_1.wav) | Samulis | CC0 1.0 | music_combat、st_dead |
| [372860](https://freesound.org/people/Samulis/sounds/372860/) | Cello Section - tremolo - E2 (trem_E1_v2_1.wav) | Samulis | CC0 1.0 | music_calm |
| [373176](https://freesound.org/people/Samulis/sounds/373176/) | F Horn - muted sustain - E#3 (MOHorn_mute_F2_v1_1.wav) | Samulis | CC0 1.0 | st_objective |
| [373179](https://freesound.org/people/Samulis/sounds/373179/) | F Horn - muted sustain - A#2 (MOHorn_mute_A#1_v2_1.wav) | Samulis | CC0 1.0 | music_calm |
| [373197](https://freesound.org/people/Samulis/sounds/373197/) | F Horn - staccato - F#2 (MOHorn_stac_G1_v1_rr1.wav) | Samulis | CC0 1.0 | music_combat |
| [373219](https://freesound.org/people/Samulis/sounds/373219/) | F Horn - staccato - D#2 (MOHorn_stac_D#1_v1_rr2.wav) | Samulis | CC0 1.0 | music_combat、st_combat |
| [373244](https://freesound.org/people/Samulis/sounds/373244/) | F Horn - sustain - C2 (MOHorn_sus_C1_v1_1.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_boss |
| [373261](https://freesound.org/people/Samulis/sounds/373261/) | F Horn - sustain - A3 (MOHorn_sus_A2_v3_1.wav) | Samulis | CC0 1.0 | st_done、st_win |
| [373269](https://freesound.org/people/Samulis/sounds/373269/) | F Horn - sustain - D3 (MOHorn_sus_D2_v4_1.wav) | Samulis | CC0 1.0 | music_combat、st_done、st_win |
| [373914](https://freesound.org/people/Samulis/sounds/373914/) | Timpani - F2 (Timpani1_Hit_v3_rr1_Sum.wav) | Samulis | CC0 1.0 | music_boss、music_calm、music_combat、st_boss、st_combat、st_win |
| [373928](https://freesound.org/people/Samulis/sounds/373928/) | Timpani - F2 (Timpani1_Hit_v3_rr2_Sum.wav) | Samulis | CC0 1.0 | music_*（3）、st_*（6） |
| [374193](https://freesound.org/people/Samulis/sounds/374193/) | Tuba - staccato - A#1 (Tuba3_stac_A#0_v2_rr1_Sum.wav) | Samulis | CC0 1.0 | music_combat、st_combat |
| [374209](https://freesound.org/people/Samulis/sounds/374209/) | Tuba - staccato - A#1 (Tuba3_stac_A#0_v2_rr2_Sum.wav) | Samulis | CC0 1.0 | music_combat |
| [374252](https://freesound.org/people/Samulis/sounds/374252/) | Tuba - sustain - D#2 (Tuba3_sus_D#1_v1_rr1_Mid.wav) | Samulis | CC0 1.0 | music_calm |
| [374265](https://freesound.org/people/Samulis/sounds/374265/) | Tuba - sustain - A#1 (Tuba3_sus_A#0_v3_rr1_Mid.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_boss |
| [374392](https://freesound.org/people/Samulis/sounds/374392/) | Viola Section - spiccato - B3 (Violas_spic_B2_v1_rr1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [374404](https://freesound.org/people/Samulis/sounds/374404/) | Viola Section - spiccato - B3 (Violas_spic_B2_v2_rr1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [374410](https://freesound.org/people/Samulis/sounds/374410/) | Viola Section - spiccato - E3 (Violas_spic_E2_v2_rr1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [374444](https://freesound.org/people/Samulis/sounds/374444/) | Viola Section - vibrato sustain - D3 (ViolaEns_susvib_D2_v1_1.wav) | Samulis | CC0 1.0 | music_calm、music_menu |
| [374457](https://freesound.org/people/Samulis/sounds/374457/) | Viola Section - vibrato sustain - D3 (ViolaEns_susvib_D2_v2_1.wav) | Samulis | CC0 1.0 | st_win |
| [374462](https://freesound.org/people/Samulis/sounds/374462/) | Viola Section - vibrato sustain - E#4 (ViolaEns_susvib_F3_v2_1.wav) | Samulis | CC0 1.0 | music_menu |
| [374476](https://freesound.org/people/Samulis/sounds/374476/) | Viola Section - tremolo - F#5 (Violas_trem_G4_v1_rr1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [374485](https://freesound.org/people/Samulis/sounds/374485/) | Viola Section - tremolo - E5 (Violas_trem_E4_v2_rr1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [374600](https://freesound.org/people/Samulis/sounds/374600/) | Violin Section - tremolo - A4 (VlnEns_Trem_A3_v1.wav) | Samulis | CC0 1.0 | music_calm、music_menu |
| [374606](https://freesound.org/people/Samulis/sounds/374606/) | Violin Section - tremolo - E5 (VlnEns_Trem_E4_v1.wav) | Samulis | CC0 1.0 | music_boss、music_calm、music_combat、music_menu、st_combat、st_scare |
| [374609](https://freesound.org/people/Samulis/sounds/374609/) | Violin Section - tremolo - F#5 (VlnEns_Trem_G4_v1.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_scare、st_win |
| [374614](https://freesound.org/people/Samulis/sounds/374614/) | Violin Section - tremolo - C5 (VlnEns_Trem_C4_v2.wav) | Samulis | CC0 1.0 | music_boss、music_calm、music_combat、st_combat、st_win |
| [374891](https://freesound.org/people/Samulis/sounds/374891/) | OldTrombone - F1 (Trombone_Short_F1_v3_2.wav) | Samulis | CC0 1.0 | music_combat、st_combat |
| [374892](https://freesound.org/people/Samulis/sounds/374892/) | OldTrombone - F1 (Trombone_Short_F1_v3_3.wav) | Samulis | CC0 1.0 | music_combat、st_combat |
| [374953](https://freesound.org/people/Samulis/sounds/374953/) | OldTrombone - A#1 (Trombone_Sustain_A#1_v5_1.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_boss |
| [374968](https://freesound.org/people/Samulis/sounds/374968/) | OldTrombone - A1 (Trombone_Sustain_A1_v4_1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [374969](https://freesound.org/people/Samulis/sounds/374969/) | OldTrombone - A1 (Trombone_Sustain_A1_v5_1.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_boss |
| [374985](https://freesound.org/people/Samulis/sounds/374985/) | OldTrombone - C2 (Trombone_Sustain_C2_v4_2.wav) | Samulis | CC0 1.0 | music_combat |
| [374986](https://freesound.org/people/Samulis/sounds/374986/) | OldTrombone - C2 (Trombone_Sustain_C2_v5_1.wav) | Samulis | CC0 1.0 | music_boss、music_combat |
| [375031](https://freesound.org/people/Samulis/sounds/375031/) | OldTrombone - F1 (Trombone_Sustain_F1_v3_1.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_boss |
| [375035](https://freesound.org/people/Samulis/sounds/375035/) | OldTrombone - F1 (Trombone_Sustain_F1_v5_2.wav) | Samulis | CC0 1.0 | music_boss、music_combat、st_boss |
| [375057](https://freesound.org/people/Samulis/sounds/375057/) | OldTrombone - G1 (Trombone_Sustain_G1_v4_1.wav) | Samulis | CC0 1.0 | music_combat |
| [375365](https://freesound.org/people/Samulis/sounds/375365/) | Snare (snare1_f_2.wav) | Samulis | CC0 1.0 | music_combat |
| [375367](https://freesound.org/people/Samulis/sounds/375367/) | Snare (snare1_ff_1.wav) | Samulis | CC0 1.0 | music_combat |
| [375396](https://freesound.org/people/Samulis/sounds/375396/) | Snare (snare1_rimshot_f.wav) | Samulis | CC0 1.0 | music_boss |
| [375518](https://freesound.org/people/Samulis/sounds/375518/) | Cymbals (susp_hit_softmall_roll1.wav) | Samulis | CC0 1.0 | music_combat |
| [375519](https://freesound.org/people/Samulis/sounds/375519/) | Cymbals (susp_hit_softmall_roll2_cresc.wav) | Samulis | CC0 1.0 | music_boss |
| [375528](https://freesound.org/people/Samulis/sounds/375528/) | Cymbals (susp_hit_woodmall_roll_fx.wav) | Samulis | CC0 1.0 | music_boss、music_combat、music_menu、st_win |
| [375531](https://freesound.org/people/Samulis/sounds/375531/) | Gong (gong_hit_ff_hard.wav) | Samulis | CC0 1.0 | st_boss |
| [375537](https://freesound.org/people/Samulis/sounds/375537/) | Gong (gong_hit_mp.wav) | Samulis | CC0 1.0 | st_dead |
| [375543](https://freesound.org/people/Samulis/sounds/375543/) | Gong (gong_hit_pp.wav) | Samulis | CC0 1.0 | music_menu |
| [381656](https://freesound.org/people/13FPanska_Prochazkova_Lucie/sounds/381656/) | oblékání a svlékání bundy - dressing and undressing jackets.wav | 13FPanska_Prochazkova_Lucie | CC0 1.0 | body_fall、cloth、gear、hurt、jump、land、melee、pickup_*（3）、step_soft、throw、weapon_draw |
| [386007](https://freesound.org/people/kessir/sounds/386007/) | Rabbit Thump on Soil | kessir | CC0 1.0 | grenade_bounce_soft、impact_dirt、melee_hit |
| [386113](https://freesound.org/people/ldezem/sounds/386113/) | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time short | ldezem | CC0 1.0 | impact_metal |
| [386114](https://freesound.org/people/ldezem/sounds/386114/) | Anvil - Lokomo 125 kg - Hammer on 3mm steel 1 time short v2 | ldezem | CC0 1.0 | impact_metal、tank_hit |
| [386117](https://freesound.org/people/ldezem/sounds/386117/) | Anvil - Lokomo A 100 kg - Forging hot steel 1 time short | ldezem | CC0 1.0 | music_boss、music_combat、st_combat、tank_hit、tank_hit_weak |
| [386173](https://freesound.org/people/ldezem/sounds/386173/) | Chain pulley 750kg - Pulled down 1 short | ldezem | CC0 1.0 | gun_lmg_mech |
| [386224](https://freesound.org/people/ldezem/sounds/386224/) | Wood - Chopping 1 snappy | ldezem | CC0 1.0 | impact_wood、wood_break |
| [386792](https://freesound.org/people/RichieMcMullen/sounds/386792/) | engine_idle_loop_2.wav | RichieMcMullen | CC0 1.0 | tank_idle |
| [388506](https://freesound.org/people/singingmonk02/sounds/388506/) | DrippingWater.wav | singingmonk02 | CC0 1.0 | drip |
| [388507](https://freesound.org/people/singingmonk02/sounds/388507/) | DrippingSink.wav | singingmonk02 | CC0 1.0 | drip |
| [389609](https://freesound.org/people/16coreyn/sounds/389609/) | Crows-Clean_mixdown.wav | 16coreyn | CC0 1.0 | crow |
| [389793](https://freesound.org/people/krnash/sounds/389793/) | Breaking Glass Window.wav | krnash | CC0 1.0 | glass_break、impact_glass |
| [389804](https://freesound.org/people/krnash/sounds/389804/) | Shattering Glass.wav | krnash | CC0 1.0 | glass_break |
| [389805](https://freesound.org/people/krnash/sounds/389805/) | Tearing Cotton Cloth.wav | krnash | CC0 1.0 | impact_cloth |
| [390124](https://freesound.org/people/XPLOman/sounds/390124/) | Door Creak 01 | XPLOman | CC0 1.0 | door_open |
| [391503](https://freesound.org/people/nathaliacv/sounds/391503/) | VELCRO.wav | nathaliacv | CC0 1.0 | pickup_item |
| [392070](https://freesound.org/people/Alexbuk/sounds/392070/) | METAL SFX & FOLEY, light metal tap with reverb (empty canister hit with a coin).wav | Alexbuk | CC0 1.0 | grenade_lever、grenade_pin |
| [394731](https://freesound.org/people/jasonlee3071/sounds/394731/) | Humming Electric Sound.mp3 | jasonlee3071 | CC0 1.0 | amb_corridor、amb_ward、eye_hum |
| [394859](https://freesound.org/people/islandan/sounds/394859/) | tlf-walking_running_gravel_02.wav | islandan | CC0 1.0 | explosion_near、impact_*（2）、rubble、step_*（2）、tank_*（2） |
| [395041](https://freesound.org/people/AslakHostaker/sounds/395041/) | Turn crank_Squeak_Old_Metal_Machine_Loop.wav | AslakHostaker | CC0 1.0 | groan_metal、music_calm、st_scare、tank_tracks |
| [395883](https://freesound.org/people/jokallset/sounds/395883/) | flame in furnace.wav | jokallset | CC0 1.0 | amb_basement、fire_loop |
| [396240](https://freesound.org/people/weaveofkev/sounds/396240/) | Welding_Electric Sparks.wav | weaveofkev | CC0 1.0 | eye_off、spark、tank_hit_weak |
| [396316](https://freesound.org/people/morganpurkis/sounds/396316/) | Meaty Gunshot.wav | morganpurkis | CC0 1.0 | hurt、impact_flesh |
| [396429](https://freesound.org/people/SoundEffEcks/sounds/396429/) | ClothingEquip.mp3 | SoundEffEcks | CC0 1.0 | ads_in、ads_out |
| [398734](https://freesound.org/people/Anthousai/sounds/398734/) | owl.wav | Anthousai | CC0 1.0 | amb_forest、owl |
| [399626](https://freesound.org/people/SoundsForHim/sounds/399626/) | Male grunt.MP3 | SoundsForHim | CC0 1.0 | enemy_death |
| [400866](https://freesound.org/people/eardeer/sounds/400866/) | metallic thumps.wav | eardeer | CC0 1.0 | door_metal_close、music_*（3）、st_*（8）、tank_*（2） |
| [401609](https://freesound.org/people/1histori/sounds/401609/) | Air Explosion.wav | 1histori | CC0 1.0 | explosion_near、tank_explode、tank_fire、tank_hit_weak |
| [402465](https://freesound.org/people/LampEight/sounds/402465/) | Door Open Close Heavy Wooden Hard Loud Creak Seal Theatre | LampEight | CC0 1.0 | door_close |
| [403642](https://freesound.org/people/LamaMakesMusic/sounds/403642/) | Wood_Bones_Break_Quick_Dry - 04.wav | LamaMakesMusic | CC0 1.0 | wood_break |
| [403643](https://freesound.org/people/LamaMakesMusic/sounds/403643/) | Wood_Bones_Break_Quick_Dry - 03.wav | LamaMakesMusic | CC0 1.0 | wood_break |
| [403644](https://freesound.org/people/LamaMakesMusic/sounds/403644/) | Wood_Bones_Break_Quick_Dry - 02.wav | LamaMakesMusic | CC0 1.0 | wood_break |
| [403645](https://freesound.org/people/LamaMakesMusic/sounds/403645/) | Wood_Bones_Break_Quick_Dry - 01.wav | LamaMakesMusic | CC0 1.0 | door_kick、fire_loop、impact_wood、wood_break |
| [405139](https://freesound.org/people/Mjeno/sounds/405139/) | Autumn leaves falling on forest floor, fly nearby | Mjeno | CC0 1.0 | amb_forest |
| [405140](https://freesound.org/people/Mjeno/sounds/405140/) | Autumn leaves falling on forest floor, moderate wind (loopable) | Mjeno | CC0 1.0 | amb_forest |
| [406197](https://freesound.org/people/kyles/sounds/406197/) | door metal big heavy close kinda slam thud echo offmic.wav | kyles | CC0 1.0 | amb_corridor、door_metal_close |
| [406270](https://freesound.org/people/Anthousai/sounds/406270/) | hit - wooden 04.wav | Anthousai | CC0 1.0 | impact_wood |
| [406272](https://freesound.org/people/Anthousai/sounds/406272/) | hit - wooden 02.wav | Anthousai | CC0 1.0 | casing_shotgun、pickup_health |
| [406274](https://freesound.org/people/Anthousai/sounds/406274/) | hit - wooden 08.wav | Anthousai | CC0 1.0 | impact_wood |
| [406276](https://freesound.org/people/Anthousai/sounds/406276/) | hit - wooden 06.wav | Anthousai | CC0 1.0 | impact_wood |
| [406628](https://freesound.org/people/tlcolbe/sounds/406628/) | Bathroom door slam open with handle_harder hit.wav | tlcolbe | CC0 1.0 | door_kick |
| [407012](https://freesound.org/people/erothebest/sounds/407012/) | Wind_Arctic_Storm_Breeze-002.wav | erothebest | CC0 1.0 | amb_forest |
| [407025](https://freesound.org/people/erothebest/sounds/407025/) | Wind_Arctic_Storm_Breeze-019.wav | erothebest | CC0 1.0 | amb_corridor |
| [407029](https://freesound.org/people/erothebest/sounds/407029/) | Wind_Arctic_Storm_Breeze-021.wav | erothebest | CC0 1.0 | amb_ward、wind_gust |
| [410559](https://freesound.org/people/MichelleGrobler/sounds/410559/) | Old camera flash.wav | MichelleGrobler | CC0 1.0 | eye_off、eye_on、nvg_off、nvg_on |
| [411370](https://freesound.org/people/penetrermind/sounds/411370/) | Gong_01.wav | penetrermind | CC0 1.0 | music_calm |
| [418009](https://freesound.org/people/derjuli/sounds/418009/) | Dripping Faucet 2 | derjuli | CC0 1.0 | amb_ward、drip |
| [418016](https://freesound.org/people/derjuli/sounds/418016/) | Dripping Faucet 3 | derjuli | CC0 1.0 | drip |
| [422342](https://freesound.org/people/BehanSean/sounds/422342/) | heavy breathing.wav | BehanSean | CC0 1.0 | heal |
| [425268](https://freesound.org/people/77Pacer/sounds/425268/) | Airplane/Tank Engine Sound | 77Pacer | CC0 1.0 | tank_idle |
| [427972](https://freesound.org/people/lipalearning/sounds/427972/) | male grunt.wav | lipalearning | CC0 1.0 | enemy_death、enemy_pain、hurt |
| [429130](https://freesound.org/people/leonelmail/sounds/429130/) | Spring Loaded Metal Door Creak Open Close 02 | leonelmail | CC0 1.0 | door_metal_open |
| [434344](https://freesound.org/people/draftcraft/sounds/434344/) | Buzzing old fridge | draftcraft | CC0 1.0 | amb_corridor、lamp_buzz |
| [434548](https://freesound.org/people/TheCurlyOne/sounds/434548/) | Scared Breathing 2.flac | TheCurlyOne | CC0 1.0 | breath_heavy |

### CC0：Free Firearm Sound Library

| 資料夾 | 檔案 | 用在 |
|---|---|---|
| 1911 | A_17、A_19、A_24、A_26、A_30、A_31、A_34P、A_36、A_42P、A_5 | gun_*（4）、hit_*（3）、nvg_*（2）、pistol_*（3）、ui_*（2） |
| AK-47 | C_1、C_10、C_11、C_13、C_14、C_15、C_2、C_28P、C_31P、C_42、C_5、C_7 | ak_*（4）、fire_select、gun_*（5）、pickup_ammo、ui_confirm、whiz |
| AR-15 | D_10、D_13、D_14、D_15、D_16、D_20、D_22、D_24P、D_27、D_29、D_32P、D_4、D_5、D_6、D_7、D_8 | ads_*（2）、carbine_*（5）、grenade_pin、gun_*（4）、lmg_*（2）、pickup_weapon、ui_deny、weapon_draw、whiz |
| CD | H_16P、H_21P | gun_shotgun_far、gun_shotgun_near、gun_shotgun_self |
| Charles Daly | H_18、H_2、H_20、H_3、H_6、H_7、H_8 | gun_shotgun_mech、gun_shotgun_near、gun_shotgun_self、shotgun_dry、shotgun_pump、shotgun_shell |
| Marvel Suppressed .22 Handgun | J_1、J_2 | gun_sup_near、gun_sup_self |
| Mosin Nagant | M_20、M_21P、M_26P、M_8、M_9 | gun_*（3）、lmg_*（2）、tank_reload、whiz |
| Nova | O_17P、O_21P、O_6 | gun_shotgun_far、gun_shotgun_near、gun_shotgun_self、shotgun_pump |
| SKS | U_14P、U_15、U_19P、U_3、U_4、U_6 | grenade_lever、gun_*（4）、lmg_*（2）、whiz |
| Tikka | W_12、W_13、W_16、W_24P、W_26、W_29P、W_4、W_5、W_6、W_9 | gun_*（4）、sniper_*（6）、whiz |
| Walther PPQ | X_11、X_17、X_18、X_2、X_31P、X_39P、X_8 | ads_in、grenade_pin、gun_*（4）、heal、hit_kill、pistol_*（2） |

<!-- audio:end -->

## 角色

<!-- char:start 由 tools/char/credits.py 產生，請勿手改 -->

`public/assets/char/`：5 個檔、共 3.6 MB，由 `node tools/char/build.mjs` 重建。
必須標示的作者與修改說明，隨遊戲發佈在 `public/assets/char/CREDITS.txt`。

| 素材 | 作者 | 授權 | 用在 | 修改 |
|---|---|---|---|---|
| [SWAT operator](https://sketchfab.com/3d-models/swat-operator-9e82fabf26194896b5ad4a364d864eab) | Mateusz Woliński（jeandiz）；作者註明部分服裝與裝備來自 ErhanMatur、Bzovius、SrGeneroso、shedmon、Albin、Mayess | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 敵兵身體、頭盔、夜視鏡、背心 | 拿掉原槍與單位字樣、夜視鏡放下、減面成三級、貼圖併成一張圖集並壓黑、加裝護甲與無線電 |
| [M4A1](https://sketchfab.com/3d-models/m4a1-40d8ef818c7549a896371cbb1f64fec6) | Firewarden | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 步槍兵與狙擊手的槍 | 拆掉手臂、減面、貼圖併入圖集、加裝消音器 |
| [Generic Red Dot Scope / Rifle Attachment Lowpoly](https://sketchfab.com/3d-models/generic-red-dot-scope-rifle-attachment-lowpoly-8bf2794c30d04fa0aed1e3df92cd8a9e) | valterjherson1 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 步槍兵的紅點鏡 | 減面、貼圖併入圖集 |
| [Nightforce ATACR 4-20x50 F1 Riflescope](https://sketchfab.com/3d-models/nightforce-atacr-4-20x50-f1-riflescope-2ae2ddbc7ee049e3afcc3117f4ce6aa5) | ense7en | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 狙擊手的瞄準鏡 | 減面、抹掉商標、貼圖併入圖集 |
| [100STYLE](https://zenodo.org/records/8127870) | Ian Mason、Sebastian Starke、Taku Komura | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 走、小跑、跑、蹲走的下半身動作 | 擷取成循環、重定向到本角色骨架 |
| [FREE [Military Soldier] RIGGED](https://sketchfab.com/3d-models/free-military-soldier-rigged-e9c56308a67d4a3db62e914fafa4d198) | BAMEN | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 動捕重定向的中介骨架（沒有放進遊戲） | 只讀取骨架與動作 |
| [AK-47](https://opengameart.org/content/ak-47-1) | taradavies；由 Operation Steel Tide（AetherRadar）改編 | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)；改編部分 [MIT](https://github.com/AetherRadar/operation-steel-tide/blob/main/LICENSE) | 衝鋒兵的槍、重裝兵的機槍 | 拆掉手臂、減面、貼圖併入圖集；機槍加上彈鼓與長槍管 |
| [Universal Animation Library（Standard）](https://quaternius.com) | Quaternius | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 衝刺的下半身動作 | 重定向到本角色骨架 |
| [green_metal_rust](https://polyhaven.com/a/green_metal_rust) | Rob Tuytel（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 重裝護甲的漆面 | 去色壓黑、併入圖集 |

M4A1、AK-47、兩支瞄具與 BAMEN 骨架取自 [IRONLINE](https://github.com/gokerabidine-gif/3d-fps) 整理過的 GLB；只用素材，沒有用它的程式，也沒有用它從 Fab 範本取得的步槍動作。
護甲板、無線電、彈鼓、消音器、長槍管是 `tools/char/armor.mjs` 與 `build_mesh.mjs` 自製的硬表面零件；瞄準、換彈、丟手榴彈、近戰、中彈、踉蹌與布娃娃是程式動作，沒有外部素材。

| 變體 | 身體三角形 LOD0 / 1 / 2 | 槍三角形 LOD0 / 1 / 2 |
|---|---|---|
| 步槍兵 `rifle` | 22,055 / 7,921 / 2,995 | 3,032 / 939 / 198 |
| 衝鋒兵 `rusher` | 18,728 / 6,733 / 2,390 | 2,999 / 948 / 253 |
| 重裝兵 `heavy` | 21,939 / 9,242 / 3,428 | 2,996 / 836 / 240 |
| 狙擊手 `sniper` | 19,109 / 6,964 / 2,475 | 3,469 / 943 / 169 |

<!-- char:end -->

## 場景與武器

<!-- scene:start 由 tools/assets/credits.py 產生，請勿手改 -->

隨遊戲發佈的是 `public/assets/CREDITS.txt` 與 `LICENSES.txt`，遊戲內看「素材來源」。這一節是從五關與多人地圖實際匯出的檔案反查出來的。

### 武器與戰車

| 素材 | 作者 | 授權 | 用在 | 修改 |
|---|---|---|---|---|
| [M4A1](https://sketchfab.com/3d-models/m4a1-40d8ef818c7549a896371cbb1f64fec6) | Firewarden | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 玩家的卡賓槍 | 移除原手臂、重排零件、調整貼圖亮度 |
| [Fps arms](https://sketchfab.com/3d-models/fps-arms-9452ce4cddde4110a4fd73e555a8e412) | bumstrum（DJMaesen） | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 玩家的手臂與手套 | 重新擺姿勢、貼圖壓暗 |
| [RPG-7](https://sketchfab.com/3d-models/01c0fa7bb9e0439cac27264b3119a3fd) | Tactical_Beard | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 火箭筒 | 減面、貼圖重新打包、拆出彈頭 |
| [T-34 85 Tank](https://sketchfab.com/3d-models/ca24cc254922473a91ec213aebd83292) | julianrijken | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 第四章的戰車與燒毀殘骸 | 拆成車體、砲塔、砲管與履帶，重新上迷彩與泥、烘焙貼圖，加上感測眼 |

瞄準鏡（`scope.glb`）是 `tools/weapon/scope.py` 自製的，狙擊槍（`sniper.glb`）是 `tools/weapon/sniper.py` 自製的。M4A1 與手臂的檔案取自 [IRONLINE](https://github.com/gokerabidine-gif/3d-fps) 整理過的 GLB；動作是程式算的，沒有用它從 Fab 範本取得的動作。

### 場景模型：CC BY 4.0（必須標示作者；修改：減面、貼圖縮小並重新打包、統一法線方向、重排光照貼圖座標）

| 素材 | 作者 | 出現在 |
|---|---|---|
| [Bunker Door Large](https://sketchfab.com/3d-models/7fd90dcd55e640a8bdbcf6e6c798ff48) | neverfollow81 | 第三章 |
| [Coal Cart](https://sketchfab.com/3d-models/04592a5b58884bc39e4e77dd7f3127e5) | darker | 第三章 |
| [Dirty Toilet](https://sketchfab.com/3d-models/389d5427a1f344c4aa4883ec5a6aaf05) | shedmon | 第一章 |
| [Dissection Table](https://sketchfab.com/3d-models/fb73798b95b84dabb5eef1b74f36b15c) | shiningsalt | 第三、四章、多人地圖 |
| [Electric motor](https://sketchfab.com/3d-models/19d028eb4e504314bf909a381b6796eb) | takeboncog | 第三章 |
| [Electrical box - FREE](https://sketchfab.com/3d-models/383a234d6d80421fbe67080048cbbc70) | Mathieu.Godard | 第一、二章 |
| [Hospital Bed](https://sketchfab.com/3d-models/f8c13a19e84343e7b644c19f7b9488d3) | loxfear | 第一、三章、多人地圖 |
| [Hospital Stretcher](https://sketchfab.com/3d-models/a74239ec0dfe454a906c339071855d87) | gunnarcorrea | 第一、二章 |
| [Industrial Work Light](https://sketchfab.com/3d-models/ff0abe17dc64498191bb41c905d00ab0) | denis_cliofas | 第三章 |
| [Laboratory / Hospital Troly](https://sketchfab.com/3d-models/7a520914b8cd429fb5972b01ee219814) | ferofluid | 第一、二、三、五章、多人地圖 |
| [Locker](https://sketchfab.com/3d-models/ed00cf5ea92741eab1d9ce1371681618) | loichuet1 | 第一、三、五章、多人地圖 |
| [Log Pile (Game Ready / 2K PBR)](https://sketchfab.com/3d-models/3f4205a30a7d4adda50c775fb8cce06c) | meerschaumdigital | 第四章 |
| [Military box with ammunition PG-7V](https://sketchfab.com/3d-models/d3049e1b629b4af2a0cc62025cd7eee0) | vanidza | 第四章 |
| [old boiler](https://sketchfab.com/3d-models/376cab2e7b9c4434b047e5d2b7a77116) | Lulaa | 第三章 |
| [Old piano.](https://sketchfab.com/3d-models/62a09b0a7c094e5585f2057d64ee31f9) | aid2901 | 第二章 |
| [Old Pipe Valve](https://sketchfab.com/3d-models/9883eac239314cb6abb1583e0e200c29) | lpfeffer | 第三章 |
| [Old Radiator](https://sketchfab.com/3d-models/8a1a2e0263aa401591c1e87d824a79ef) | thethieme | 第一、二章、多人地圖 |
| [Old Sink](https://sketchfab.com/3d-models/4e8ce1e067b6426494cf724dbe4e0f71) | shedmon | 第一、二、三章、多人地圖 |
| [Old Soviet Transformer Low-Poly](https://sketchfab.com/3d-models/13124cf4ef264a2eabe79b92679d6d49) | MrUnityCreations | 第三、五章、多人地圖 |
| [Operating Table](https://sketchfab.com/3d-models/e3a4512227d34b098e2ef0d11c8a80fd) | shashkinv1ad | 第一章、多人地圖 |
| [PE-77-D Generator](https://sketchfab.com/3d-models/05cb0187751541f195d8b7cf3c4736ef) | krambulini | 第三章 |
| [Rusty Filing Cabinet](https://sketchfab.com/3d-models/619484b78fbe449ea5c0cdb68e8f2bd6) | pamikoe | 第一、三章 |
| [Rusty Wheelbarrow](https://sketchfab.com/3d-models/2be2971dbfa742c292bfff11451d5bb8) | MrM0lten | 第三章 |
| [Stretcher](https://sketchfab.com/3d-models/bd69f5a963714cb2b2c08ee098a03aab) | Odlab | 第一、二、三、五章、多人地圖 |
| [Tank Trap](https://sketchfab.com/3d-models/483a5b9634b541c18180936ef434a522) | Killian_Delias | 第四章 |
| [Wheelchair](https://sketchfab.com/3d-models/54911b7d81a44991804c87c6fc58c4df) | maxencerouillet | 第一、二、三、五章、多人地圖 |

### 場景模型：Poly Haven（CC0）

| 素材 | 作者 | 出現在 |
|---|---|---|
| [Ammo Box](https://polyhaven.com/a/ammo_box) | DanKit | 第四、五章 |
| [Arm Chair 01](https://polyhaven.com/a/ArmChair_01) | Kirill Sannikov | 第二章 |
| [Barrel_01](https://polyhaven.com/a/Barrel_01) | Jorge Camacho | 第一、二、三、四、五章、多人地圖 |
| [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01) | Rahul Chaudhary | 第一、二、三、五章 |
| [Chandelier 03](https://polyhaven.com/a/Chandelier_03) | Kirill Sannikov | 第二章 |
| [Chinese Tea Table](https://polyhaven.com/a/chinese_tea_table) | Kirill Sannikov | 第六章 |
| [Concrete Road Barrier 02](https://polyhaven.com/a/concrete_road_barrier_02) | Amal Kumar | 第五章 |
| [Covered Car](https://polyhaven.com/a/covered_car) | MP | 第五章 |
| [Dead Tree Trunk 02](https://polyhaven.com/a/dead_tree_trunk_02) | Jenelle van Heerden、Rico Cilliers | 第四章 |
| [Dry Branches Medium 01](https://polyhaven.com/a/dry_branches_medium_01) | Rico Cilliers | 第四章 |
| [Fern 02](https://polyhaven.com/a/fern_02) | Rico Cilliers、Rob Tuytel | 第六章 |
| [Katana Stand 01](https://polyhaven.com/a/katana_stand_01) | Rico Cilliers | 第六章 |
| [Medical Box](https://polyhaven.com/a/medical_box) | Ulan Cabanilla | 第一、二、三、五章 |
| [Metal Jerrycan Green](https://polyhaven.com/a/metal_jerrycan_green) | Ulan Cabanilla | 第四章 |
| [Metal Office Desk](https://polyhaven.com/a/metal_office_desk) | Ulan Cabanilla | 第一、二、三章、多人地圖 |
| [Metal Trash Can](https://polyhaven.com/a/metal_trash_can) | GurJas Studios | 第五章 |
| [Old Military Crate](https://polyhaven.com/a/old_military_crate) | Jack Mavar | 第四章 |
| [Painted Wooden Bench](https://polyhaven.com/a/painted_wooden_bench) | Kirill Sannikov | 第二章、多人地圖 |
| [Painted Wooden Cabinet](https://polyhaven.com/a/painted_wooden_cabinet) | Kirill Sannikov | 第一、二、三章、多人地圖 |
| [Painted Wooden Cabinet 02](https://polyhaven.com/a/painted_wooden_cabinet_02) | Kirill Sannikov | 第一章、多人地圖 |
| [Painted Wooden Chair 01](https://polyhaven.com/a/painted_wooden_chair_01) | Kuutti Siitonen | 第一、二、三章 |
| [Painted Wooden Sofa](https://polyhaven.com/a/painted_wooden_sofa) | Kirill Sannikov | 第二章 |
| [Plastic Crate 02](https://polyhaven.com/a/plastic_crate_02) | Fabi_G | 第五章 |
| [Plastic Monobloc Chair 01](https://polyhaven.com/a/plastic_monobloc_chair_01) | Kuutti Siitonen | 第五章 |
| [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) | Kless Gyzen | 第四、六章 |
| [Root Cluster 01](https://polyhaven.com/a/root_cluster_01) | Jenelle van Heerden、Rico Cilliers | 第四章 |
| [School Chair 01](https://polyhaven.com/a/SchoolChair_01) | Ethan Place | 第一、二、四章 |
| [Security Camera 01](https://polyhaven.com/a/security_camera_01) | Alexander Otterbeck、Yann Kervran | 第五章 |
| [Steel Frame Shelves 01](https://polyhaven.com/a/steel_frame_shelves_01) | James Ray Cock | 第一、二、三、五章 |
| [Street Lamp 02](https://polyhaven.com/a/street_lamp_02) | Josh Dean | 第五章 |
| [Trashbag](https://polyhaven.com/a/trashbag) | Benny Weimer | 第五章 |
| [Tree Stump 01](https://polyhaven.com/a/tree_stump_01) | Rob Tuytel | 第四、六章 |
| [Tree Stump 02](https://polyhaven.com/a/tree_stump_02) | Rob Tuytel | 第四章 |
| [Utility Box 02](https://polyhaven.com/a/utility_box_02) | James Ray Cock | 第五章 |
| [Vintage Grandfather Clock 01](https://polyhaven.com/a/vintage_grandfather_clock_01) | Yann Kervran、James Ray Cock | 第二章 |
| [Vintage Radio Transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | Mateusz Sadek | 第二章 |
| [Vintage Suitcase](https://polyhaven.com/a/vintage_suitcase) | Maximilian Schuster | 第二、五章 |
| [Water Manhole Cover](https://polyhaven.com/a/water_manhole_cover) | Raunox | 第五章 |
| [Wicker Basket 01](https://polyhaven.com/a/wicker_basket_01) | Kuutti Siitonen | 第六章 |
| [Wine Barrel 01](https://polyhaven.com/a/wine_barrel_01) | James Ray Cock | 第六章 |
| [Wooden Bookshelf Worn](https://polyhaven.com/a/wooden_bookshelf_worn) | Ulan Cabanilla | 第二、五章 |
| [Wooden Bucket 01](https://polyhaven.com/a/wooden_bucket_01) | James Ray Cock | 第六章 |
| [Wooden Ladder](https://polyhaven.com/a/wooden_ladder) | Miroslav Turura | 第六章 |
| [Wooden Military Crate](https://polyhaven.com/a/wooden_military_crate) | Prabhjinder Singh | 第一、二、三、四、五章、多人地圖 |

### 掃描材質：Poly Haven（CC0）

| 素材 | 作者 | 用在 |
|---|---|---|
| [Asphalt 02](https://polyhaven.com/a/asphalt_02) | Rob Tuytel | 第五章的柏油路 |
| [Bamboo Wall](https://polyhaven.com/a/bamboo_wall) | Amal Kumar | 竹子 |
| [Bark Brown 02](https://polyhaven.com/a/bark_brown_02) | Rob Tuytel | 樹皮 |
| [Blue Plaster Weathered](https://polyhaven.com/a/blue_plaster_weathered) | Amal Kumar | 牆面 |
| [Brown Mud 02](https://polyhaven.com/a/brown_mud_02) | Rob Tuytel | 戰車的泥 |
| [Brown Mud 03](https://polyhaven.com/a/brown_mud_03) | Rob Tuytel | 泥地、戰車的泥 |
| [Clay Plaster](https://polyhaven.com/a/clay_plaster) | Amal Kumar | 土牆、天花板 |
| [Concrete Debris](https://polyhaven.com/a/concrete_debris) | Amal Kumar | 碎料 |
| [Concrete Floor Damaged 01](https://polyhaven.com/a/concrete_floor_damaged_01) | Rob Tuytel | 水泥地 |
| [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) | Charlotte Baglioni | 第五章的人行道與屋頂 |
| [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006) | Dario Barresi、Charlotte Baglioni | 碉堡水泥 |
| [Damaged Plaster](https://polyhaven.com/a/damaged_plaster) | Amal Kumar | 牆面 |
| [Dark Wooden Planks](https://polyhaven.com/a/dark_wooden_planks) | Amal Kumar | 木柱、樑、木地板 |
| [Dirty Concrete](https://polyhaven.com/a/dirty_concrete) | Rob Tuytel | 水泥、戰車的雨痕 |
| [Factory Brick](https://polyhaven.com/a/factory_brick) | Rob Tuytel | 磚牆 |
| [Forest Floor](https://polyhaven.com/a/forest_floor) | eye-candy.xyz | 竹林泥地 |
| [Green Metal Rust](https://polyhaven.com/a/green_metal_rust) | Rob Tuytel | 漆面鐵件、重裝護甲、戰車漆面 |
| [Hessian 230](https://polyhaven.com/a/hessian_230) | colormass、Rico Cilliers | 沙包 |
| [Japanese Stone Wall](https://polyhaven.com/a/japanese_stone_wall) | Charlotte Baglioni、Dario Barresi、Rico Cilliers | 石垣 |
| [Japanese Wooden Wall](https://polyhaven.com/a/japanese_wooden_wall) | Charlotte Baglioni | 木板外牆 |
| [Leaves Forest Ground](https://polyhaven.com/a/leaves_forest_ground) | Dario Barresi、Dimitrios Savva | 落葉地 |
| [Mud Forest](https://polyhaven.com/a/mud_forest) | eye-candy.xyz | 林地土 |
| [Painted Metal Shutter](https://polyhaven.com/a/painted_metal_shutter) | Dario Barresi、Rico Cilliers、Charlotte Baglioni | 第五章的鐵捲門 |
| [Peeling Painted Wall](https://polyhaven.com/a/peeling_painted_wall) | Dimitrios Savva | 牆面剝漆 |
| [Rectangular Facade Tiles](https://polyhaven.com/a/rectangular_facade_tiles) | Charlotte Baglioni | 第五章的外牆磁磚 |
| [Reed Roof 03](https://polyhaven.com/a/reed_roof_03) | Rob Tuytel | 茅草屋頂、草靶 |
| [Rock Face](https://polyhaven.com/a/rock_face) | Dario Barresi、Greg Zaal | 人頭山的岩壁 |
| [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel | 壕溝原木 |
| [Rubble](https://polyhaven.com/a/rubble) | Amal Kumar | 瓦礫 |
| [Rust Coarse 01](https://polyhaven.com/a/rust_coarse_01) | Dimitrios Savva、Rico Cilliers | 鏽、戰車的鏽 |
| [Stone Pathway](https://polyhaven.com/a/stone_pathway) | Amal Kumar | 石板地 |
| [Tatami Mat](https://polyhaven.com/a/tatami_mat) | Charlotte Baglioni | 榻榻米 |
| [White Plaster 02](https://polyhaven.com/a/white_plaster_02) | Rob Tuytel | 牆面 |
| [Wood Peeling Paint Weathered](https://polyhaven.com/a/wood_peeling_paint_weathered) | Rob Tuytel、Dimitrios Savva | 門窗木料 |
| [Worn Plaster Wall](https://polyhaven.com/a/worn_plaster_wall) | Dimitrios Savva | 牆面 |
| [Worn Tile Floor](https://polyhaven.com/a/worn_tile_floor) | Dimitrios Savva | 地磚 |

### 解剖掛圖與 X 光片：公有領域、CC0

| 素材 | 作者 | 授權 | 用在 |
|---|---|---|---|
| [Normal posteroanterior (PA) chest radiograph (X-ray).jpg](https://commons.wikimedia.org/wiki/File%3ANormal_posteroanterior_%28PA%29_chest_radiograph_%28X-ray%29.jpg) | Mikael Häggström | CC0 1.0 | X 光片：胸腔 |
| [X-ray of normal hand by dorsoplantar projection.jpg](https://commons.wikimedia.org/wiki/File%3AX-ray_of_normal_hand_by_dorsoplantar_projection.jpg) | Mikael Häggström, M.D. | CC0 1.0 | X 光片：手掌 |
| [Gray188.png](https://commons.wikimedia.org/wiki/File%3AGray188.png) | Henry Vandyke Carter | 公有領域 | X 光片：顱骨側面 |
| [Gray190.png](https://commons.wikimedia.org/wiki/File%3AGray190.png) | Henry Vandyke Carter | 公有領域 | 掛圖與 X 光片：顱骨正面 |
| [Gray490.png](https://commons.wikimedia.org/wiki/File%3AGray490.png) | Henry Vandyke Carter | 公有領域 | 掛圖：胸腔 |
| [Gray869.png](https://commons.wikimedia.org/wiki/File%3AGray869.png) | Henry Vandyke Carter | 公有領域 | 掛圖與黑板：眼球 |
| [Gray889.png](https://commons.wikimedia.org/wiki/File%3AGray889.png) | Henry Vandyke Carter | 公有領域 | 掛圖：眼外肌 |

### 字型與程式庫

| 名稱 | 授權 |
|---|---|
| [Noto Sans TC（思源黑體）](https://fonts.google.com/noto/specimen/Noto+Sans+TC) | SIL OFL 1.1 |
| [Barlow Condensed](https://github.com/jpt/barlow) | SIL OFL 1.1 |
| [three.js](https://threejs.org) | MIT |
| [Rapier](https://rapier.rs) | Apache 2.0 |
| [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) | MIT |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) | MIT |

枯樹（`public/assets/trees/`）、遠景樹林、火光煙塵貼圖、指示牌與所有建築幾何都是 `tools/` 裡的程式產生的。

<!-- scene:end -->

## 第二關道具

模型用 `tools/level/props.py` 依 `tools/level/spec_l2.json` 減面，貼圖重新打包成 `public/assets/tex/props/`。

| 來源 | 作者 | 授權 | 用在 | 修改 |
|---|---|---|---|---|
| [Chandelier 03](https://polyhaven.com/a/Chandelier_03) | Kirill Sannikov（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 大廳吊燈（可以打下來） | 減面到 7,500 面，鐵鍊自製 |
| [Painted Wooden Bench](https://polyhaven.com/a/painted_wooden_bench) | Kirill Sannikov（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 候診長椅 | 減面、整體壓暗 |
| [Painted Wooden Sofa](https://polyhaven.com/a/painted_wooden_sofa) | Kirill Sannikov（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 有扶手的長椅 | 減面、整體壓暗 |
| [Wooden Bookshelf Worn](https://polyhaven.com/a/wooden_bookshelf_worn) | Ulan Cabanilla（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 檔案室的木架、音樂室書櫃 | 減面，卷宗自製 |
| [Vintage Radio Transceiver](https://polyhaven.com/a/vintage_radio_transceiver) | Mateusz Sadek（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 三個中繼器的主機 | 拿掉話筒與電鍵、減面，燈條與天線自製 |
| [Vintage Grandfather Clock 01](https://polyhaven.com/a/vintage_grandfather_clock_01) | Yann Kervran、James Ray Cock（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 大廳落地鐘 | 減面 |
| [Vintage Suitcase](https://polyhaven.com/a/vintage_suitcase) | Maximilian Schuster（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 沒帶走的行李箱 | 只取其中一只、減面 |
| [Arm Chair 01](https://polyhaven.com/a/ArmChair_01) | Kirill Sannikov（Poly Haven） | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 迴廊單人椅 | 減面 |
| [Old piano.](https://sketchfab.com/3d-models/62a09b0a7c094e5585f2057d64ee31f9) | aid2901 | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | 音樂室直立鋼琴 | 減面、貼圖重新打包。**必須標示作者**，已登記在 `assets_src/obja/credits.json` |

自製：
- `public/assets/tex/props/deco2_*.webp`（門牌、海報、告示、肖像、樂譜、地毯、窗簾、卷宗、藥瓶標籤）全部由 `tools/level/l2_deco.py` 畫出來，文字用 Noto Sans TC（SIL OFL 1.1）。
- 牆上的立體金屬字「日光所及　皆可痊癒」由同一套字型轉成網格。
- 建築、樓梯、柱子、欄杆、拱窗、櫃台、玻璃櫃、四抽鐵櫃、窗簾、天線、電纜與碎料都是 `tools/level/l2.py` 程式產生的幾何。

## 第三關道具

模型都取自 Sketchfab（經 [Objaverse](https://huggingface.co/datasets/allenai/objaverse) 鏡像下載），授權是 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)，發佈時**必須標示作者**。共同的修改：減面、貼圖縮到 1024 或 512、法線方向統一、重新排光照貼圖座標。

| 道具 | 素材 | 作者 | 用在 | 修改 |
|---|---|---|---|---|
| `dynamo` | [PE-77-D Generator](https://sketchfab.com/3d-models/05cb0187751541f195d8b7cf3c4736ef) | krambulini | 控制平台上的發電機 | 拿掉底板、減面到 6,500、重算圓滑法線 |
| `coalcart` | [Coal Cart](https://sketchfab.com/3d-models/04592a5b58884bc39e4e77dd7f3127e5) | darker | 煤車（鍋爐房、坑道、卸煤場） | 減面到 3,000 |
| `oldtank` | [old boiler](https://sketchfab.com/3d-models/376cab2e7b9c4434b047e5d2b7a77116) | Lulaa | 鍋爐房兩側的老水箱 | 減面到 4,600 |
| `ecabinet` | [Old Soviet Transformer Low-Poly](https://sketchfab.com/3d-models/13124cf4ef264a2eabe79b92679d6d49) | MrUnityCreations | 平台與牆邊的配電櫃 | 減面到 1,800 |
| `bunkerdoor` | [Bunker Door Large](https://sketchfab.com/3d-models/7fd90dcd55e640a8bdbcf6e6c798ff48) | neverfollow81 | 防爆門、樓梯間鐵門 | 拆成兩扇、減面到 3,800 |
| `worklamp` | [Industrial Work Light](https://sketchfab.com/3d-models/ff0abe17dc64498191bb41c905d00ab0) | denis_cliofas | 平台上的立式工作燈 | 減面到 3,200 |
| `valve` | [Old Pipe Valve](https://sketchfab.com/3d-models/9883eac239314cb6abb1583e0e200c29) | lpfeffer | 蒸氣閥門與各處手輪閥 | 減面到 1,500 |
| `motor` | [Electric motor](https://sketchfab.com/3d-models/19d028eb4e504314bf909a381b6796eb) | takeboncog | 循環泵浦的馬達 | 減面到 2,200 |
| `steeltable` | [Dissection Table](https://sketchfab.com/3d-models/fb73798b95b84dabb5eef1b74f36b15c) | shiningsalt | 太平間的不鏽鋼台 | 減面到 2,600 |
| `barrow` | [Rusty Wheelbarrow](https://sketchfab.com/3d-models/2be2971dbfa742c292bfff11451d5bb8) | MrM0lten | 獨輪手推車 | 減面到 2,000 |

沒有外部素材的部分：
- 21 塊搪瓷牌、銘牌與吊牌（`public/assets/tex/l3_sign.webp`）由 `tools/level/make_tex_l3.py` 畫出來。
- 兩座鍋爐、控制台、充電架、換氣扇、管線、冷藏櫃、排水溝、卸煤架、電線桿都是 `tools/level/l3.py` 用程式建的。
- 坑道出口的枯樹、土坡、擋土牆與遠景沿用第四關的素材（`assets/trees/`、`l4_*` 貼圖），來源見第四關那一節。

## 多人地圖道具

「手術教室」沒有新增外部 3D 模型，家具和器材都取自前四關已經登記過的道具庫（出現在哪裡見「場景與武器」），只換了顏色、縮放與擺法。

新的圖集 `public/assets/tex/props/deco3_*.webp` 由 `tools/level/m1_deco.py` 畫出來，其中的解剖圖和 X 光片底圖取自[維基共享資源](https://commons.wikimedia.org/)，原始檔與授權記在 `assets_src/pd/credits.json`（下載時逐檔核對過 sha1）：

| 圖集裡的內容 | 底圖 | 作者 | 授權 | 修改 |
|---|---|---|---|---|
| X 光片：胸腔 | [chest radiograph](https://commons.wikimedia.org/wiki/File%3ANormal_posteroanterior_%28PA%29_chest_radiograph_%28X-ray%29.jpg) | Mikael Häggström | CC0 1.0 | 裁切、改成藍灰色調 |
| X 光片：手掌 | [hand, dorsoplantar projection](https://commons.wikimedia.org/wiki/File%3AX-ray_of_normal_hand_by_dorsoplantar_projection.jpg) | Mikael Häggström, M.D. | CC0 1.0 | 同上 |
| X 光片：顱骨正面、側面 | [Gray190](https://commons.wikimedia.org/wiki/File%3AGray190.png)、[Gray188](https://commons.wikimedia.org/wiki/File%3AGray188.png) | Henry Vandyke Carter | 公有領域 | 線稿反相成底片，加上遊戲裡的義眼與接線 |
| 掛圖：顱骨、胸腔、眼球（黑板上也有一幅）、眼外肌 | [Gray190](https://commons.wikimedia.org/wiki/File%3AGray190.png)、[Gray490](https://commons.wikimedia.org/wiki/File%3AGray490.png)、[Gray869](https://commons.wikimedia.org/wiki/File%3AGray869.png)、[Gray889](https://commons.wikimedia.org/wiki/File%3AGray889.png) | Henry Vandyke Carter | 公有領域 | 印在舊紙上、加中文標題與污漬 |

沒有外部素材的部分：
- 黑板、手術排程、視力表、門牌、警告牌、控制面板、時鐘、卷宗、瓶身標籤、屏風布也在同一張圖集，由 `m1_deco.py` 畫出來，文字用 Noto Sans TC（SIL OFL 1.1）。
- 階梯看台、天窗、無影燈、X 光機、鉛屏風、燈箱、滅菌鍋、玻璃器械櫃、點滴架、鐵架與所有建築幾何由 `tools/level/m1.py`、`tools/level/kit.py` 產生。

## 多頭蛇

造型圖與四張元素貼圖（`public/assets/fx/hydra_*.webp`）由 OpenAI Codex 的生圖功能依文字描述產生。頭的模型（`hydra_head.bin`）用同一批圖經 [TRELLIS](https://github.com/microsoft/TRELLIS)（MIT）轉成 3D，再由 `tools/assets/hydra_head.py` 減面。沒有用到別人的模型或遊戲畫面。
