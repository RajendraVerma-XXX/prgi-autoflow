import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { Page } from "@playwright/test";


export class ProfileAutomationEngine {


constructor(
private page:Page
){}



async scanFields(){


console.log(
"===== SCANNING PROFILE FIELDS ====="
);



const fields =
await this.page.locator(
ModuleSelectors.S0001
)
.evaluateAll(
(elements:any[])=>{


return elements.map(
(el:any)=>({


control:
el.getAttribute(
"formcontrolname"
),


tag:
el.tagName,


type:
el.type || "",


value:
el.value || "",


disabled:
el.disabled || false,


readonly:
el.readOnly || false


})

);


}
);



console.table(
fields
);



return fields;


}






private analyzeField(
field:any
){



if(
field.disabled ||
field.readonly
){

return "SKIP";

}



if(
field.tag==="MAT-SELECT"
){

return "DROPDOWN";

}



if(
field.type==="checkbox" ||
field.type==="radio"
){

return "CHECKBOX";

}



if(
field.tag==="INPUT" ||
field.tag==="TEXTAREA"
){

return "TEXT";

}



return "UNKNOWN";


}









async processFields(
fields:any[],
textData:any,
dropdownData:any
){


console.log(
"===== PROCESSING SCANNED FIELDS ====="
);



for(
const field of fields
){



const action =
this.analyzeField(
field
);



console.log(
field.control,
"=>",
action
);




switch(action){



case "TEXT":


if(
textData[field.control] !== undefined
){


await this.fillText(
field.control,
String(
textData[field.control]
)
);


}


break;





case "DROPDOWN":

if(
dropdownData[field.control]
){


const selected =
await this.selectDropdown(
field.control,
dropdownData[field.control]
);



if(selected){


console.log(
"WAITING AFTER DROPDOWN CHANGE",
field.control
);



await this.page.waitForTimeout(
3000
);



}


}


break;





case "CHECKBOX":


await this.selectCheckbox();


break;





case "SKIP":


console.log(
"SKIPPED",
field.control
);


break;



default:


console.log(
"UNKNOWN CONTROL",
field.control
);


}



}


}









private async fillText(
control:string,
value:string
){

const field =
this.page.locator(
`[formcontrolname="${control}"]`
)
.first();


if(await field.count()===0){

console.log(
"FIELD NOT FOUND",
control
);

return false;

}


console.log(
"FILL",
control,
value
);


await field.scrollIntoViewIfNeeded();


await field.fill(
value
);


await field.dispatchEvent(
"input"
);

await field.dispatchEvent(
"change"
);

await field.dispatchEvent(
"blur"
);



if(control==="pincode"){

console.log(
"WAITING PINCODE RESPONSE"
);


await this.page.waitForTimeout(
8000
);

}



await this.page.waitForTimeout(
1500
);



console.log(
"UPDATED",
control,
await field.inputValue()
.catch(()=> "")
);



return true;


}









private async selectDropdown(
control:string,
pattern:RegExp
){


console.log(
"SELECT DROPDOWN",
control
);



const dropdown =
this.page.locator(
`[formcontrolname="${control}"]`
)
.first();



if(
await dropdown.count()===0
){

console.log(
"DROPDOWN NOT FOUND",
control
);

return false;

}



await dropdown.scrollIntoViewIfNeeded();



await dropdown.click({
force:true
});



await this.page.waitForTimeout(
1500
);



console.log(
"AVAILABLE OPTIONS",
await this.page.locator(
ModuleSelectors.S0007
)
.allInnerTexts()
);



const option =
this.page.locator(
ModuleSelectors.S0007
)
.filter({
hasText:pattern
})
.last();



if(
await option.count()===0
){

console.log(
"OPTION NOT FOUND",
control
);


await this.page.keyboard.press(
"Escape"
)
.catch(()=>{});


return false;

}



await option.click({
force:true
});



await this.page.waitForTimeout(
3000
);



await this.page.evaluate(()=>{

document
.querySelectorAll(
"mat-select"
)
.forEach(
(el:any)=>{

el.dispatchEvent(
new Event(
"change",
{
bubbles:true
}
)
);

});

});



if(
control==="stateId"
){

console.log(
"WAIT STATE API"
);


await this.page.waitForTimeout(
8000
);


}



if(
control==="districtId"
){

console.log(
"WAIT DISTRICT API"
);


await this.page.waitForTimeout(
8000
);


}



if(
control==="addressProffDocument"
){

console.log(
"WAIT ADDRESS PROOF FILE ENABLE"
);


await this.page.waitForTimeout(
8000
);


}



console.log(
"SELECTED",
control
);



return true;


}









private async selectCheckbox(){



const inputs =
this.page.locator(
ModuleSelectors.S0008
);



const count =
await inputs.count();





for(
let i=0;
i<count;
i++
){



const input =
inputs.nth(i);




if(
await input.isVisible()
.catch(
()=>false
)
){



const checked =
await input.isChecked()
.catch(
()=>false
);




if(
!checked
){


await input.check({
force:true
})
.catch(
async()=>{


await input.click({
force:true
})
.catch(
()=>{}
);


}

);



console.log(
"CHECKED",
i
);



}


}



}


}




}