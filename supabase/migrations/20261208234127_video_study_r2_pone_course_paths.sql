-- Applied to the existing project as migration 20261208234127.
-- Preserve catalog RLS and allow only approved resource URL patterns.
alter table public.video_study_catalog
 drop constraint video_study_catalog_course_path_check,
 add constraint video_study_catalog_course_path_check
 check (course_path ~ '^/data/video-study/[A-Za-z0-9_-]+(/[A-Za-z0-9_-]+)*\.json$'
     or course_path ~ '^https://u\.pone\.rs/[A-Za-z0-9_-]+\.(json|txt)$');
