-- =============================================================================
-- int map (Roadkeep) — Demo seed data (matches roadmaps/management/commands/seed_demo.py)
-- Safe to run multiple times: existing titles are skipped.
-- =============================================================================

do $$
declare
  v_id bigint;
  v_cp bigint;
begin
  -- 1. Python from Scratch
  if not exists (select 1 from public.roadmaps where title = 'Python from Scratch') then
    insert into public.roadmaps (title, slug, description, status, submitter_name)
    values (
      'Python from Scratch',
      'python-from-scratch',
      'From never having written code to building small, useful programs. Uses free, well-regarded material only.',
      'approved',
      'Roadkeep'
    ) returning id into v_id;

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Install Python and write your first program', 'Get a working setup and run something.', 0)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'The official Python tutorial', 'https://docs.python.org/3/tutorial/',
       'Start with the first few chapters. Short, accurate and written by the language''s maintainers.', 0);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Learn the fundamentals', 'Variables, loops, functions, lists and dictionaries.', 1)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'CS50''s Introduction to Programming with Python', 'https://cs50.harvard.edu/python/',
       'Video lectures with problem sets. Best if you like structure and deadlines.', 0),
      (v_cp, 'url', 'Automate the Boring Stuff with Python', 'https://automatetheboringstuff.com/',
       'A free book that teaches through practical tasks. Best if you learn by doing.', 1),
      (v_cp, 'url', 'Python tutorial: data structures', 'https://docs.python.org/3/tutorial/datastructures.html',
       'Lists, dictionaries, sets and tuples in the official documentation. Best if you prefer to read.', 2);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Practise with small problems', 'Turn knowledge into reflex.', 2)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Exercism: Python track', 'https://exercism.org/tracks/python',
       'Exercises with feedback from mentors.', 0),
      (v_cp, 'url', 'A tour of the standard library', 'https://docs.python.org/3/tutorial/stdlib.html',
       'Learn what Python already gives you before reinventing it.', 1);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Build something real', 'A project is where it all comes together.', 3)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Project-based learning (curated list)', 'https://github.com/practical-tutorials/project-based-learning',
       'Pick a tutorial for a project that interests you and build it end to end.', 0);
  end if;

  -- 2. Linear Algebra Essentials
  if not exists (select 1 from public.roadmaps where title = 'Linear Algebra Essentials') then
    insert into public.roadmaps (title, slug, description, status, submitter_name)
    values (
      'Linear Algebra Essentials',
      'linear-algebra-essentials',
      'Vectors, matrices and the ideas behind them, with intuition first and calculation second.',
      'approved',
      'Roadkeep'
    ) returning id into v_id;

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Build geometric intuition', 'See what vectors and matrices do before computing anything.', 0)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Essence of linear algebra (3Blue1Brown)', 'https://www.3blue1brown.com/topics/linear-algebra',
       'A short video series that makes the ideas visual.', 0);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Vectors, matrices and systems of equations', 'The core toolkit.', 1)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Khan Academy: Linear algebra', 'https://www.khanacademy.org/math/linear-algebra',
       'Gentle, with practice exercises.', 0),
      (v_cp, 'url', 'MIT 18.06 Linear Algebra', 'https://ocw.mit.edu/courses/18-06-linear-algebra-spring-2010/',
       'Full university lectures and problem sets. Faster and more rigorous.', 1);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Eigenvalues and applications', 'Where the subject earns its keep.', 2)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Khan Academy: Alternate bases and eigen-topics', 'https://www.khanacademy.org/math/linear-algebra',
       'Work through the later units on eigenvectors and change of basis.', 0);
  end if;

  -- 3. How Computers Work: Logic to CPU
  if not exists (select 1 from public.roadmaps where title = 'How Computers Work: Logic to CPU') then
    insert into public.roadmaps (title, slug, description, status, submitter_name)
    values (
      'How Computers Work: Logic to CPU',
      'how-computers-work-logic-to-cpu',
      'Start from a single logic gate and work up to a machine that runs programs.',
      'approved',
      'Roadkeep'
    ) returning id into v_id;

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Boolean logic and gates', 'AND, OR, NOT and how they combine.', 0)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Nand to Tetris', 'https://www.nand2tetris.org/',
       'Build a whole computer from one gate. The first projects cover logic gates.', 0),
      (v_cp, 'url', 'Logic.ly', 'https://logic.ly',
       'Drag-and-drop circuits to try ideas instantly.', 1);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'Build an arithmetic circuit', 'Adders and the ALU.', 1)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Ben Eater: Building an 8-bit computer', 'https://eater.net/8bit',
       'Video series that builds real hardware, step by step.', 0);

    insert into public.checkpoints (roadmap_id, title, description, "order")
    values (v_id, 'From gates to a CPU', 'Registers, memory and the fetch-decode-execute cycle.', 2)
    returning id into v_cp;
    insert into public.resources (checkpoint_id, kind, title, url, description, "order") values
      (v_cp, 'url', 'Nand to Tetris (CPU and memory projects)', 'https://www.nand2tetris.org/',
       'Continue with the memory and CPU projects.', 0),
      (v_cp, 'url', 'Crash Course Computer Science', 'https://thecrashcourse.com/topic/computerscience/',
       'A friendly overview of the whole stack.', 1);
  end if;
end $$;
