const test=require('node:test');
const assert=require('node:assert/strict');
const loadClient=require('./helpers/load-api-client.cjs');
const offering={id:'class1',code:'SYN101',name:'Synthetic class',subjectName:'Synthetic subject',semesterName:'Synthetic semester'};
const record={id:'enrollment1',courseOfferingId:'class1',studentId:'student1',status:'APPROVED'};

test('Enrollment loading reuses owner class metadata without another class-list request',async()=>{
  const calls=[];
  const {teacherApi}=loadClient(async(url)=>{calls.push(url);return Response.json([record]);},'https://java.test/api/v1');
  const result=await teacherApi.getEnrollments(undefined,[offering]);
  assert.deepEqual(calls,['https://java.test/api/v1/teacher/course-offerings/class1/enrollments']);
  assert.equal(result[0].offeringCode,'SYN101');assert.equal(result[0].studentId,'student1');
});

test('No owned classes means no redundant enrollment or class-list calls',async()=>{
  let calls=0;
  const {teacherApi}=loadClient(async()=>{calls++;throw new Error('Unexpected request');},'https://java.test/api/v1');
  const result=await teacherApi.getEnrollments(undefined,[]);
  assert.equal(result.length,0);assert.equal(calls,0);
});

test('Selected class still relies on Java authorization when metadata is supplied',async()=>{
  const {teacherApi}=loadClient(async()=>Response.json({code:'FORBIDDEN',message:'Synthetic denied class'},{status:403}),'https://java.test/api/v1');
  await assert.rejects(teacherApi.getEnrollments('class1',[offering]),{status:403,code:'FORBIDDEN'});
});
