-- Source names become knowledge titles; Arabic ones let Arabic questions match them.
update public.import_sources s set source_name = v.name, next_sync_at = now(), updated_at = now()
from (values
 ('uon-registration','عمادة القبول والتسجيل — Registration and Records'),
 ('uon-policies','السياسات واللوائح الأكاديمية — Academic Policies'),
 ('uon-prospective','الطلبة المرتقبون والقبول — Prospective Students'),
 ('uon-current-students','الطلبة المنتظمون — Current Students'),
 ('uon-student-affairs','عمادة شؤون الطلاب وخدمة المجتمع — Student Affairs'),
 ('uon-library','المكتبة الرئيسية — Main Library'),
 ('uon-writing-center','مركز مهارات الكتابة — The Writing Center'),
 ('uon-learning-enhancement','مركز تعزيز التعلم — Learning Enhancement Center'),
 ('uon-cis','مركز نظم المعلومات ومختبرات الحاسب — Center for Information Systems'),
 ('uon-lifelong-learning','معهد التعلم مدى الحياة — Lifelong Learning Institute'),
 ('uon-graduate-studies','الدراسات العليا: الماجستير والدكتوراه — Graduate Studies'),
 ('uon-arts-sciences','كلية العلوم والآداب — Arts and Sciences'),
 ('uon-economics-is','كلية الاقتصاد والإدارة ونظم المعلومات — Economics, Management and IS'),
 ('uon-engineering','كلية الهندسة والعمارة — Engineering and Architecture'),
 ('uon-health-sciences','كلية العلوم الصحية: التمريض والصيدلة — Health Sciences')
) as v(sid,name)
where s.provider = 'university_page' and s.source_id = v.sid;
